// Edge Function: cm-evolution
// Server-side proxy for Evolution API v1/v2 configuration, read-only instance listing,
// Anti-Ban guarded message dispatching (individual, paced bulk step, direct batch), and message logs.
import { handleCors, jsonResponse, maskSecret } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";
import { clampAntiBanSettings, computeRandomDelayMs, DEFAULT_ANTIBAN_SETTINGS } from "../_shared/antiban.ts";
import {
  dispatchEvolutionText,
  getAntiBanQuotaUsage,
  listEvolutionInstancesReadOnly,
  validateEvolutionBaseUrl,
} from "../_shared/evolution.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireTenantAuth(req);
  if (!auth) {
    return jsonResponse(req, { data: null, error: "Autenticação obrigatória." }, 401);
  }

  try {
    // GET: Return masked config + Anti-Ban quota usage + recent audit logs
    if (req.method === "GET") {
      const [{ data: cfg }, usage, { data: messages }] = await Promise.all([
        auth.admin.from("cm_evolution_config").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
        getAntiBanQuotaUsage(auth.admin, auth.tenantId),
        auth.admin
          .from("cm_messages")
          .select("*")
          .eq("tenant_id", auth.tenantId)
          .order("created_at", { ascending: false })
          .limit(80),
      ]);

      const safeAntiBan = clampAntiBanSettings(cfg ?? DEFAULT_ANTIBAN_SETTINGS);

      return jsonResponse(req, {
        data: {
          config: {
            base_url: cfg?.base_url ?? "",
            has_api_key: Boolean(cfg?.api_key),
            api_key_masked: maskSecret(cfg?.api_key),
            selected_instance: cfg?.selected_instance ?? "",
            auto_on_med_taken: cfg?.auto_on_med_taken ?? true,
            auto_on_med_missed: cfg?.auto_on_med_missed ?? true,
            auto_on_emergency: cfg?.auto_on_emergency ?? true,
            auto_on_appointment: cfg?.auto_on_appointment ?? true,
            tpl_med_taken: cfg?.tpl_med_taken ?? "",
            tpl_med_missed: cfg?.tpl_med_missed ?? "",
            tpl_emergency: cfg?.tpl_emergency ?? "",
            tpl_appointment: cfg?.tpl_appointment ?? "",
            ...safeAntiBan,
          },
          usage,
          messages: messages ?? [],
        },
        error: null,
      });
    }

    // PUT: Update Evolution API settings, event templates, and Anti-Ban limits
    if (req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const { data: existing } = await auth.admin
        .from("cm_evolution_config")
        .select("api_key, base_url")
        .eq("tenant_id", auth.tenantId)
        .maybeSingle();

      let baseUrl = existing?.base_url ?? "";
      if (typeof body.base_url === "string") {
        const trimmed = body.base_url.trim();
        if (trimmed) {
          const check = validateEvolutionBaseUrl(trimmed);
          if (!check.valid) {
            return jsonResponse(req, { data: null, error: check.error || "URL base inválida." }, 400);
          }
          baseUrl = check.normalized;
        } else {
          baseUrl = "";
        }
      }

      const apiKey =
        typeof body.api_key === "string" && body.api_key.trim().length > 0
          ? body.api_key.trim()
          : (existing?.api_key ?? "");

      const clamped = clampAntiBanSettings(body);

      const payload = {
        tenant_id: auth.tenantId,
        base_url: baseUrl,
        api_key: apiKey,
        selected_instance: typeof body.selected_instance === "string" ? body.selected_instance.trim().slice(0, 80) : "",
        auto_on_med_taken: body.auto_on_med_taken !== false,
        auto_on_med_missed: body.auto_on_med_missed !== false,
        auto_on_emergency: body.auto_on_emergency !== false,
        auto_on_appointment: body.auto_on_appointment !== false,
        tpl_med_taken: typeof body.tpl_med_taken === "string" ? body.tpl_med_taken.slice(0, 600) : undefined,
        tpl_med_missed: typeof body.tpl_med_missed === "string" ? body.tpl_med_missed.slice(0, 600) : undefined,
        tpl_emergency: typeof body.tpl_emergency === "string" ? body.tpl_emergency.slice(0, 600) : undefined,
        tpl_appointment: typeof body.tpl_appointment === "string" ? body.tpl_appointment.slice(0, 600) : undefined,
        ...clamped,
        updated_at: new Date().toISOString(),
      };

      const { data: saved, error } = await auth.admin
        .from("cm_evolution_config")
        .upsert(payload, { onConflict: "tenant_id" })
        .select("*")
        .single();

      if (error) {
        return jsonResponse(req, { data: null, error: "Erro ao salvar configuração da Evolution API." }, 500);
      }

      const usage = await getAntiBanQuotaUsage(auth.admin, auth.tenantId);
      return jsonResponse(req, {
        data: {
          config: {
            ...saved,
            api_key: undefined,
            has_api_key: Boolean(saved.api_key),
            api_key_masked: maskSecret(saved.api_key),
          },
          usage,
        },
        error: null,
      });
    }

    // POST: list_instances (READ-ONLY) OR send (individual / bulk step / batch)
    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const action = String(body.action ?? "send");

      if (action === "list_instances") {
        const { data: existing } = await auth.admin
          .from("cm_evolution_config")
          .select("base_url, api_key")
          .eq("tenant_id", auth.tenantId)
          .maybeSingle();

        const baseUrl = String(body.base_url ?? existing?.base_url ?? "").trim();
        const apiKey = String(body.api_key ?? existing?.api_key ?? "").trim();

        const result = await listEvolutionInstancesReadOnly(baseUrl, apiKey);
        if (result.error) {
          return jsonResponse(req, { data: null, error: result.error }, 400);
        }
        return jsonResponse(req, { data: { instances: result.instances }, error: null });
      }

      if (action === "send") {
        // Direct batch mode (with server wait cap)
        if (Array.isArray(body.recipients) && body.recipients.length > 0) {
          const template = String(body.message ?? "").trim();
          if (!template) return jsonResponse(req, { data: null, error: "Mensagem vazia." }, 400);

          const { data: cfg } = await auth.admin
            .from("cm_evolution_config")
            .select("*")
            .eq("tenant_id", auth.tenantId)
            .maybeSingle();
          const antiBan = clampAntiBanSettings(cfg ?? DEFAULT_ANTIBAN_SETTINGS);

          const MAX_SERVER_WAIT_MS = 35_000;
          let waitedMs = 0;
          let sent = 0;
          let failed = 0;
          let skippedAntiban = 0;
          const results: unknown[] = [];

          for (let idx = 0; idx < body.recipients.length; idx++) {
            const r = body.recipients[idx] as { phone?: string; name?: string; caregiver_id?: string };
            let delayAppliedMs = 0;
            if (idx > 0 && antiBan.antiban_enabled && waitedMs < MAX_SERVER_WAIT_MS) {
              delayAppliedMs = Math.min(
                computeRandomDelayMs(antiBan.delay_min_sec, antiBan.delay_max_sec),
                MAX_SERVER_WAIT_MS - waitedMs,
              );
              await new Promise((res) => setTimeout(res, delayAppliedMs));
              waitedMs += delayAppliedMs;
            }

            const personalized = template.replace(/\{\{nome\}\}/g, String(r.name ?? "").trim() || "Familiar");
            const out = await dispatchEvolutionText({
              admin: auth.admin,
              tenantId: auth.tenantId,
              phoneRaw: String(r.phone ?? ""),
              message: personalized,
              eventType: "bulk",
              caregiverId: r.caregiver_id ?? null,
              delayAppliedMs,
              maxRetries: Number(body.retries) || 2,
            });

            if (out.status === "sent") sent += 1;
            else if (out.status === "skipped_antiban") skippedAntiban += 1;
            else failed += 1;
            results.push(out);
          }

          return jsonResponse(req, {
            data: { sent, failed, skipped_antiban: skippedAntiban, results },
            error: null,
          });
        }

        // Individual or paced bulk step
        const phone = String(body.phone ?? "").trim();
        const rawMessage = String(body.message ?? "").trim();
        if (!phone || !rawMessage) {
          return jsonResponse(req, { data: null, error: "Informe telefone e mensagem." }, 400);
        }

        const personalized = rawMessage.replace(
          /\{\{nome\}\}/g,
          String(body.recipient_name ?? "").trim() || "Familiar",
        );

        const eventType = body.event_type === "bulk" ? "bulk" : "manual";
        const out = await dispatchEvolutionText({
          admin: auth.admin,
          tenantId: auth.tenantId,
          phoneRaw: phone,
          message: personalized,
          eventType,
          caregiverId: body.caregiver_id ?? null,
          elderId: body.elder_id ?? null,
          delayAppliedMs: Math.max(0, Math.round(Number(body.delay_applied_ms) || 0)),
          maxRetries: Number(body.retries) || 2,
        });

        if (out.status === "skipped_antiban") {
          return jsonResponse(
            req,
            {
              data: {
                message_id: out.messageId,
                phone_sanitized: out.phoneSanitized,
                status: out.status,
                antiban_reason: out.antibanReason,
                attempts: 0,
              },
              error: out.error || "Bloqueado pela proteção Anti-Ban.",
            },
            429,
          );
        }

        if (!out.ok) {
          return jsonResponse(req, { data: out, error: out.error || "Falha ao enviar mensagem." }, 400);
        }

        return jsonResponse(req, {
          data: {
            message_id: out.messageId,
            phone_sanitized: out.phoneSanitized,
            status: out.status,
            attempts: out.attempts,
          },
          error: null,
        });
      }

      return jsonResponse(req, { data: null, error: "Ação desconhecida." }, 400);
    }

    return jsonResponse(req, { data: null, error: "Método não suportado." }, 405);
  } catch {
    return jsonResponse(req, { data: null, error: "Erro interno no serviço Evolution API." }, 500);
  }
});
