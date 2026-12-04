// Edge Function: cm-workspace
// Manages multi-tenant workspace creation (onboarding), profile retrieval, and workspace preferences.
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth, verifyUserFromJwt } from "../_shared/auth.ts";
import { sanitizePhoneNumber } from "../_shared/phone.ts";
import { hashTutorPin, isValidTutorPin, verifyTutorPin } from "../_shared/pin.ts";

const TENANT_PUBLIC_FIELDS =
  "id, name, slug, care_mode_default, portal_default, tutor_pin_enabled, emergency_notes, webhook_secret, created_at";

const DEFAULT_WORKFLOW_NODES = [
  {
    id: "trigger-webhook",
    type: "trigger",
    title: "Webhook Evolution API",
    subtitle: "Recebe mensagens messages.upsert e sanitiza telefone BR (+55)",
    enabled: true,
    config: { event: "messages.upsert", ignoreGroups: true },
  },
  {
    id: "care-context",
    type: "context",
    title: "Contexto Clínico, Doses & Água",
    subtitle: "Sincroniza medicamentos, doses de hoje, hidratação, consultas e FAQ",
    enabled: true,
    config: { includeMedications: true, includeWater: true, includeKnowledgeBase: true },
  },
  {
    id: "ai-agent",
    type: "ai",
    title: "Agente IA OpenAI",
    subtitle: "Responde familiares com dados reais e identifica confirmações de dose/água",
    enabled: true,
    config: { allowCareAction: true },
  },
  {
    id: "care-action",
    type: "action",
    title: "Registrar no Painel de Cuidado",
    subtitle: "Lança confirmação de remédio ou água no histórico do idoso",
    enabled: true,
    config: { autoLogConfirmations: true },
  },
  {
    id: "evolution-reply",
    type: "reply",
    title: "Disparo Evolution API",
    subtitle: "Envia resposta segura no WhatsApp e grava auditoria em cm_messages",
    enabled: true,
    config: { sanitizePhone: true, retryOnFail: true },
  },
];

const DEFAULT_WORKFLOW_EDGES = [
  { from: "trigger-webhook", to: "care-context" },
  { from: "care-context", to: "ai-agent" },
  { from: "ai-agent", to: "care-action" },
  { from: "care-action", to: "evolution-reply" },
];

function slugify(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "familia";
  const rand = crypto.randomUUID().slice(0, 6);
  return `${base}-${rand}`;
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    if (req.method === "GET") {
      const auth = await requireTenantAuth(req);
      if (!auth) {
        return jsonResponse(req, { data: null, error: "Sessão não encontrada ou workspace não inicializado." }, 401);
      }

      const { data: tenant, error } = await auth.admin
        .from("cm_tenants")
        .select(TENANT_PUBLIC_FIELDS)
        .eq("id", auth.tenantId)
        .single();

      if (error || !tenant) {
        return jsonResponse(req, { data: null, error: "Workspace não encontrado." }, 404);
      }

      return jsonResponse(req, {
        data: {
          tenant,
          member: {
            user_id: auth.userId,
            email: auth.email,
            full_name: auth.memberName,
            role: auth.role,
          },
        },
        error: null,
      });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));

      // Server-side Tutor PIN verification (never exposes pin hash to client)
      if (body.action === "verify_tutor_pin") {
        const auth = await requireTenantAuth(req);
        if (!auth) {
          return jsonResponse(req, { data: null, error: "Autenticação obrigatória." }, 401);
        }
        const { data: tenantRow, error: fetchErr } = await auth.admin
          .from("cm_tenants")
          .select("tutor_pin_enabled, tutor_pin_hash")
          .eq("id", auth.tenantId)
          .single();

        if (fetchErr || !tenantRow) {
          return jsonResponse(req, { data: null, error: "Espaço não encontrado." }, 404);
        }
        if (!tenantRow.tutor_pin_enabled || !tenantRow.tutor_pin_hash) {
          return jsonResponse(req, { data: { verified: true }, error: null });
        }

        const pin = String(body.pin ?? "").trim();
        const verified = await verifyTutorPin(pin, tenantRow.tutor_pin_hash);
        if (!verified) {
          return jsonResponse(req, { data: { verified: false }, error: "Código do tutor incorreto." }, 403);
        }
        return jsonResponse(req, { data: { verified: true }, error: null });
      }

      // Bootstrap new workspace for newly registered user
      const user = await verifyUserFromJwt(req);
      if (!user) {
        return jsonResponse(req, { data: null, error: "Autenticação obrigatória." }, 401);
      }

      const existing = await user.admin
        .from("cm_tenant_members")
        .select(`tenant_id, cm_tenants(${TENANT_PUBLIC_FIELDS})`)
        .eq("user_id", user.userId)
        .limit(1)
        .maybeSingle();

      if (existing.data?.tenant_id) {
        return jsonResponse(req, {
          data: {
            tenant: Array.isArray(existing.data.cm_tenants)
              ? existing.data.cm_tenants[0]
              : existing.data.cm_tenants,
            already_existed: true,
          },
          error: null,
        });
      }

      const workspaceName = String(body.workspace_name ?? "").trim().slice(0, 80);
      const memberName = String(body.full_name ?? user.fullName).trim().slice(0, 80);
      const elderName = String(body.elder_name ?? "").trim().slice(0, 80);
      const phoneInput = String(body.phone ?? "").trim();

      if (workspaceName.length < 2) {
        return jsonResponse(req, { data: null, error: "Informe o nome da família ou espaço de cuidado." }, 400);
      }

      let phoneSanitized: string | null = null;
      if (phoneInput) {
        const check = sanitizePhoneNumber(phoneInput);
        if (!check.valid) {
          return jsonResponse(req, { data: null, error: check.error || "Telefone inválido." }, 400);
        }
        phoneSanitized = check.sanitized;
      }

      const slug = slugify(workspaceName);
      const { data: tenant, error: tenantErr } = await user.admin
        .from("cm_tenants")
        .insert({
          name: workspaceName,
          slug,
          owner_user_id: user.userId,
          care_mode_default: "senior",
          portal_default: "elder",
        })
        .select(TENANT_PUBLIC_FIELDS)
        .single();

      if (tenantErr || !tenant) {
        return jsonResponse(req, { data: null, error: "Não foi possível criar o workspace." }, 500);
      }

      await Promise.all([
        user.admin.from("cm_tenant_members").insert({
          tenant_id: tenant.id,
          user_id: user.userId,
          full_name: memberName || "Responsável",
          role: "owner",
          phone_sanitized: phoneSanitized,
        }),
        user.admin.from("cm_evolution_config").insert({ tenant_id: tenant.id }),
        user.admin.from("cm_ai_agent_config").insert({ tenant_id: tenant.id }),
        user.admin.from("cm_workflows").insert({
          tenant_id: tenant.id,
          name: "Fluxo Principal · Acompanhamento WhatsApp IA",
          is_active: true,
          nodes: DEFAULT_WORKFLOW_NODES,
          edges: DEFAULT_WORKFLOW_EDGES,
        }),
      ]);

      if (elderName) {
        const { data: elder } = await user.admin
          .from("cm_elders")
          .insert({
            tenant_id: tenant.id,
            full_name: elderName,
            daily_water_goal_ml: 2000,
          })
          .select("id")
          .single();

        if (elder?.id && phoneSanitized) {
          await user.admin.from("cm_caregivers").insert({
            tenant_id: tenant.id,
            elder_id: elder.id,
            full_name: memberName || "Responsável Principal",
            relationship: "Familiar Responsável",
            caregiver_type: "family",
            phone_raw: phoneInput,
            phone_sanitized: phoneSanitized,
            email: user.email,
            is_emergency_primary: true,
            receive_med_alerts: true,
          });
        }
      }

      return jsonResponse(req, { data: { tenant, already_existed: false }, error: null }, 201);
    }

    if (req.method === "PATCH") {
      const auth = await requireTenantAuth(req);
      if (!auth) {
        return jsonResponse(req, { data: null, error: "Não autorizado." }, 401);
      }

      const body = await req.json().catch(() => ({}));
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof body.name === "string" && body.name.trim().length >= 2) {
        updates.name = body.name.trim().slice(0, 80);
      }
      if (body.care_mode_default === "senior" || body.care_mode_default === "caregiver") {
        updates.care_mode_default = body.care_mode_default;
      }
      if (body.portal_default === "elder" || body.portal_default === "tutor") {
        updates.portal_default = body.portal_default;
      }
      if (typeof body.emergency_notes === "string") {
        updates.emergency_notes = body.emergency_notes.trim().slice(0, 600);
      }
      if (typeof body.tutor_pin === "string" && body.tutor_pin.trim().length > 0) {
        if (!isValidTutorPin(body.tutor_pin)) {
          return jsonResponse(req, { data: null, error: "O PIN do tutor deve conter entre 4 e 6 números." }, 400);
        }
        updates.tutor_pin_hash = await hashTutorPin(body.tutor_pin);
        updates.tutor_pin_enabled = body.tutor_pin_enabled !== false;
      } else if (typeof body.tutor_pin_enabled === "boolean") {
        updates.tutor_pin_enabled = body.tutor_pin_enabled;
      }

      const { data: updated, error } = await auth.admin
        .from("cm_tenants")
        .update(updates)
        .eq("id", auth.tenantId)
        .select(TENANT_PUBLIC_FIELDS)
        .single();

      if (error) {
        return jsonResponse(req, { data: null, error: "Erro ao atualizar configurações do espaço." }, 500);
      }

      return jsonResponse(req, { data: { tenant: updated }, error: null });
    }

    return jsonResponse(req, { data: null, error: "Método não suportado." }, 405);
  } catch {
    return jsonResponse(req, { data: null, error: "Erro interno ao processar workspace." }, 500);
  }
});
