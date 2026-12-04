// Edge Function: cm-webhook-evolution
// 5-Node WhatsApp AI Pipeline (messages.upsert) + Authenticated Live Simulator (?action=simulate)
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { createAdminClient, requireTenantAuth } from "../_shared/auth.ts";
import { sanitizePhoneNumber } from "../_shared/phone.ts";
import { dispatchEvolutionText } from "../_shared/evolution.ts";
import { buildCareSystemPrompt, runOpenAiTurn, type ChatTurn } from "../_shared/openai.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse(req, { data: null, error: "Apenas POST é aceito." }, 405);
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  try {
    // -------------------------------------------------------------------------
    // MODE A: Authenticated Live Simulator from Dashboard (?action=simulate)
    // -------------------------------------------------------------------------
    if (action === "simulate") {
      const auth = await requireTenantAuth(req);
      if (!auth) {
        return jsonResponse(req, { data: null, error: "Autenticação obrigatória para simular." }, 401);
      }

      const body = await req.json().catch(() => ({}));
      const message = String(body.message ?? "").trim();
      const history: ChatTurn[] = Array.isArray(body.history) ? body.history.slice(-12) : [];
      if (!message) {
        return jsonResponse(req, { data: null, error: "Digite uma mensagem para testar o agente." }, 400);
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      const startOfDay = `${todayStr}T00:00:00.000Z`;

      const [agentRes, eldersRes, medsRes, logsRes, waterRes, apptsRes, kbRes] = await Promise.all([
        auth.admin.from("cm_ai_agent_config").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
        auth.admin.from("cm_elders").select("*").eq("tenant_id", auth.tenantId),
        auth.admin.from("cm_medications").select("*").eq("tenant_id", auth.tenantId).eq("is_active", true),
        auth.admin.from("cm_medication_logs").select("*").eq("tenant_id", auth.tenantId).eq("scheduled_date", todayStr),
        auth.admin.from("cm_water_logs").select("amount_ml").eq("tenant_id", auth.tenantId).gte("logged_at", startOfDay),
        auth.admin.from("cm_appointments").select("*").eq("tenant_id", auth.tenantId).eq("status", "scheduled").order("appointment_at"),
        auth.admin.from("cm_knowledge_base").select("title, category, content").eq("tenant_id", auth.tenantId).eq("is_active", true),
      ]);

      const agent = agentRes.data;
      if (!agent?.openai_api_key) {
        return jsonResponse(req, { data: null, error: "Configure a chave da OpenAI no painel antes de simular." }, 400);
      }

      const todayWaterMl = (waterRes.data ?? []).reduce((sum, r) => sum + Number(r.amount_ml || 0), 0);
      const systemPrompt = buildCareSystemPrompt({
        tenantName: auth.tenantName,
        agent,
        elders: eldersRes.data ?? [],
        medications: medsRes.data ?? [],
        todayLogs: logsRes.data ?? [],
        todayWaterMl,
        appointments: apptsRes.data ?? [],
        knowledge: kbRes.data ?? [],
      });

      const aiOut = await runOpenAiTurn({
        apiKey: agent.openai_api_key,
        model: agent.model || "gpt-4o-mini",
        temperature: Number(agent.temperature ?? 0.4),
        systemPrompt,
        history: [...history, { role: "user", content: message }],
      });

      return jsonResponse(req, {
        data: {
          reply: aiOut.reply,
          care_action: aiOut.careAction,
          medications_loaded: medsRes.data?.length ?? 0,
          knowledge_loaded: kbRes.data?.length ?? 0,
        },
        error: null,
      });
    }

    // -------------------------------------------------------------------------
    // MODE B: Evolution API Inbound Webhook (?tenant=<slug>&secret=<secret>)
    // -------------------------------------------------------------------------
    const tenantSlug = url.searchParams.get("tenant") ?? "";
    const secret = url.searchParams.get("secret") ?? req.headers.get("x-webhook-secret") ?? "";

    if (!tenantSlug || !secret) {
      return jsonResponse(req, { data: null, error: "Credenciais de webhook ausentes." }, 401);
    }

    const admin = createAdminClient();
    const { data: tenant } = await admin
      .from("cm_tenants")
      .select("id, name, slug, webhook_secret")
      .eq("slug", tenantSlug)
      .maybeSingle();

    if (!tenant || tenant.webhook_secret !== secret) {
      return jsonResponse(req, { data: null, error: "Webhook não autorizado." }, 401);
    }

    const payload = await req.json().catch(() => ({}));
    const rawEvent = String(payload?.event ?? "messages.upsert").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (rawEvent !== "messagesupsert") {
      return jsonResponse(req, { data: { ignored: rawEvent }, error: null });
    }

    const msgData = payload?.data ?? {};
    const key = msgData?.key ?? {};
    if (key?.fromMe === true) {
      return jsonResponse(req, { data: { ignored: "fromMe" }, error: null });
    }

    const remoteJid = String(key?.remoteJid ?? "");
    if (!remoteJid || remoteJid.endsWith("@g.us") || remoteJid === "status@broadcast") {
      return jsonResponse(req, { data: { ignored: "group_or_status" }, error: null });
    }

    // Evolution API v2.2+ @lid support via key.remoteJidAlt
    const effectiveJid = remoteJid.endsWith("@lid") && key?.remoteJidAlt
      ? String(key.remoteJidAlt)
      : remoteJid;
    const rawPhone = effectiveJid.replace(/@s\.whatsapp\.net$/i, "").replace(/@c\.us$/i, "");
    const phoneCheck = sanitizePhoneNumber(rawPhone);
    if (!phoneCheck.valid || !phoneCheck.sanitized) {
      return jsonResponse(req, { data: { ignored: "invalid_phone" }, error: null });
    }

    const m = msgData?.message ?? {};
    const incomingText = String(
      m?.conversation ??
      m?.extendedTextMessage?.text ??
      m?.buttonsResponseMessage?.selectedDisplayText ??
      m?.listResponseMessage?.title ??
      m?.templateButtonReplyMessage?.selectedDisplayText ??
      m?.imageMessage?.caption ??
      m?.videoMessage?.caption ??
      "",
    ).trim();

    if (!incomingText) {
      return jsonResponse(req, { data: { ignored: "empty_text" }, error: null });
    }

    const phoneSanitized = phoneCheck.sanitized;

    // 01. TRIGGER: Record inbound message
    await admin.from("cm_messages").insert({
      tenant_id: tenant.id,
      direction: "inbound",
      event_type: "inbound_webhook",
      message: incomingText,
      phone_sanitized: phoneSanitized,
      instance_name: String(payload?.instance ?? ""),
      status: "received",
      attempts: 1,
    });

    // 02. CONTEXT: Load workflow, agent, real care data, and session in parallel
    const todayStr = new Date().toISOString().slice(0, 10);
    const startOfDay = `${todayStr}T00:00:00.000Z`;

    const [wfRes, agentRes, eldersRes, medsRes, logsRes, waterRes, apptsRes, kbRes, sessionRes] = await Promise.all([
      admin.from("cm_workflows").select("*").eq("tenant_id", tenant.id).maybeSingle(),
      admin.from("cm_ai_agent_config").select("*").eq("tenant_id", tenant.id).maybeSingle(),
      admin.from("cm_elders").select("*").eq("tenant_id", tenant.id),
      admin.from("cm_medications").select("*").eq("tenant_id", tenant.id).eq("is_active", true),
      admin.from("cm_medication_logs").select("*").eq("tenant_id", tenant.id).eq("scheduled_date", todayStr),
      admin.from("cm_water_logs").select("amount_ml").eq("tenant_id", tenant.id).gte("logged_at", startOfDay),
      admin.from("cm_appointments").select("*").eq("tenant_id", tenant.id).eq("status", "scheduled").order("appointment_at"),
      admin.from("cm_knowledge_base").select("title, category, content").eq("tenant_id", tenant.id).eq("is_active", true),
      admin.from("cm_conversation_sessions").select("*").eq("tenant_id", tenant.id).eq("phone_sanitized", phoneSanitized).maybeSingle(),
    ]);

    const wfNodes = Array.isArray(wfRes.data?.nodes) ? (wfRes.data.nodes as Array<{ id?: string; enabled?: boolean }>) : [];
    const isNodeEnabled = (nodeId: string) => {
      const n = wfNodes.find((x) => x.id === nodeId);
      return n ? n.enabled !== false : true;
    };

    const agent = agentRes.data;
    if (
      wfRes.data?.is_active === false ||
      !isNodeEnabled("trigger-webhook") ||
      !isNodeEnabled("ai-agent") ||
      !agent?.enabled ||
      !agent?.openai_api_key ||
      sessionRes.data?.handoff_to_human
    ) {
      return jsonResponse(req, { data: { received: true, ai_skipped: true }, error: null });
    }

    const todayWaterMl = (waterRes.data ?? []).reduce((sum, r) => sum + Number(r.amount_ml || 0), 0);
    const systemPrompt = isNodeEnabled("care-context") && agent.auto_sync_care_data !== false
      ? buildCareSystemPrompt({
          tenantName: tenant.name,
          agent,
          elders: eldersRes.data ?? [],
          medications: medsRes.data ?? [],
          todayLogs: logsRes.data ?? [],
          todayWaterMl,
          appointments: apptsRes.data ?? [],
          knowledge: kbRes.data ?? [],
        })
      : String(agent.system_prompt || "Você é a assistente do CuidarMais.");

    const prevHistory: ChatTurn[] = Array.isArray(sessionRes.data?.messages) ? sessionRes.data.messages : [];
    const nextHistory: ChatTurn[] = [...prevHistory.slice(-12), { role: "user", content: incomingText }];

    // 03. AI: OpenAI Chat Completion
    const aiOut = await runOpenAiTurn({
      apiKey: agent.openai_api_key,
      model: agent.model || "gpt-4o-mini",
      temperature: Number(agent.temperature ?? 0.4),
      systemPrompt,
      history: nextHistory,
    });

    await admin.from("cm_conversation_sessions").upsert(
      {
        tenant_id: tenant.id,
        phone_sanitized: phoneSanitized,
        messages: [...nextHistory, { role: "assistant", content: aiOut.reply }].slice(-16),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id,phone_sanitized" },
    );

    // 04. ACTION: Optional auto-log confirmation (water or medication)
    const primaryElder = eldersRes.data?.[0];
    if (aiOut.careAction && agent.auto_log_confirmations && isNodeEnabled("care-action") && primaryElder?.id) {
      if (aiOut.careAction.type === "log_water") {
        const ml = Math.min(1000, Math.max(100, Math.round(Number(aiOut.careAction.amount_ml) || 250)));
        await admin.from("cm_water_logs").insert({
          tenant_id: tenant.id,
          elder_id: primaryElder.id,
          amount_ml: ml,
          container_label: `WhatsApp (${ml} ml)`,
          recorded_by_name: String(msgData?.pushName || "WhatsApp"),
        });
      }
    }

    // 05. REPLY: Send response via Evolution API
    if (isNodeEnabled("evolution-reply")) {
      await dispatchEvolutionText({
        admin,
        tenantId: tenant.id,
        phoneRaw: phoneSanitized,
        message: aiOut.reply,
        eventType: "ai_reply",
        elderId: primaryElder?.id ?? null,
        maxRetries: 2,
      });
    }

    return jsonResponse(req, { data: { processed: true, replied: isNodeEnabled("evolution-reply") }, error: null });
  } catch {
    return jsonResponse(req, { data: null, error: "Erro ao processar webhook Evolution." }, 500);
  }
});
