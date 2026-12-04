// Edge Function: cm-ai
// Manages OpenAI Agent configuration (masked key), Care Knowledge Base CRUD, and 5-node Workflow.
import { handleCors, jsonResponse, maskSecret } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";
import { ALLOWED_OPENAI_MODELS } from "../_shared/openai.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireTenantAuth(req);
  if (!auth) {
    return jsonResponse(req, { data: null, error: "Autenticação obrigatória." }, 401);
  }

  const url = new URL(req.url);
  const resource = url.searchParams.get("resource") ?? "bundle";
  const id = url.searchParams.get("id");

  try {
    // GET bundle: returns agent config (masked), knowledge base, workflow, and webhook URL metadata
    if (resource === "bundle" && req.method === "GET") {
      const [{ data: agent }, { data: kb }, { data: wf }, { data: tenant }] = await Promise.all([
        auth.admin.from("cm_ai_agent_config").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
        auth.admin.from("cm_knowledge_base").select("*").eq("tenant_id", auth.tenantId).order("created_at", { ascending: false }),
        auth.admin.from("cm_workflows").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
        auth.admin.from("cm_tenants").select("slug, webhook_secret").eq("id", auth.tenantId).single(),
      ]);

      return jsonResponse(req, {
        data: {
          agent: {
            enabled: agent?.enabled ?? true,
            has_openai_key: Boolean(agent?.openai_api_key),
            openai_key_masked: maskSecret(agent?.openai_api_key),
            model: agent?.model ?? "gpt-4o-mini",
            agent_name: agent?.agent_name ?? "Clara · Assistente CuidarMais",
            tone: agent?.tone ?? "Acolhedora, clara e objetiva",
            temperature: Number(agent?.temperature ?? 0.4),
            greeting_message: agent?.greeting_message ?? "",
            system_prompt: agent?.system_prompt ?? "",
            auto_sync_care_data: agent?.auto_sync_care_data ?? true,
            auto_log_confirmations: agent?.auto_log_confirmations ?? true,
            fallback_human_message: agent?.fallback_human_message ?? "",
          },
          knowledge: kb ?? [],
          workflow: wf ?? null,
          webhook_meta: {
            tenant_slug: tenant?.slug ?? "",
            webhook_secret: tenant?.webhook_secret ?? "",
          },
        },
        error: null,
      });
    }

    // PUT agent config (never clears openai_api_key when omitted)
    if (resource === "ai-config" && req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const { data: existing } = await auth.admin
        .from("cm_ai_agent_config")
        .select("openai_api_key")
        .eq("tenant_id", auth.tenantId)
        .maybeSingle();

      const safeModel = ALLOWED_OPENAI_MODELS.includes(body.model) ? body.model : "gpt-4o-mini";
      const safeTemp = Math.min(1, Math.max(0, Number(body.temperature ?? 0.4)));
      const apiKey =
        typeof body.openai_api_key === "string" && body.openai_api_key.trim().length > 0
          ? body.openai_api_key.trim()
          : (existing?.openai_api_key ?? "");

      const { data: saved, error } = await auth.admin
        .from("cm_ai_agent_config")
        .upsert(
          {
            tenant_id: auth.tenantId,
            enabled: body.enabled !== false,
            openai_api_key: apiKey,
            model: safeModel,
            agent_name: String(body.agent_name ?? "Clara · Assistente CuidarMais").slice(0, 80),
            tone: String(body.tone ?? "Acolhedora e objetiva").slice(0, 120),
            temperature: safeTemp,
            greeting_message: String(body.greeting_message ?? "").slice(0, 500),
            system_prompt: String(body.system_prompt ?? "").slice(0, 2000),
            auto_sync_care_data: body.auto_sync_care_data !== false,
            auto_log_confirmations: body.auto_log_confirmations !== false,
            fallback_human_message: String(body.fallback_human_message ?? "").slice(0, 400),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "tenant_id" },
        )
        .select("*")
        .single();

      if (error) return jsonResponse(req, { data: null, error: "Erro ao salvar Agente IA." }, 500);

      return jsonResponse(req, {
        data: {
          ...saved,
          openai_api_key: undefined,
          has_openai_key: Boolean(saved.openai_api_key),
          openai_key_masked: maskSecret(saved.openai_api_key),
        },
        error: null,
      });
    }

    // Knowledge Base CRUD
    if (resource === "knowledge") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const title = String(body.title ?? "").trim().slice(0, 120);
        const content = String(body.content ?? "").trim().slice(0, 2000);
        if (!title || !content) return jsonResponse(req, { data: null, error: "Preencha título e conteúdo." }, 400);
        const category = ["medicamentos", "rotina", "emergencia", "consultas", "cuidados"].includes(body.category)
          ? body.category
          : "rotina";
        const { data, error } = await auth.admin
          .from("cm_knowledge_base")
          .insert({ tenant_id: auth.tenantId, title, category, content, is_active: true })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao salvar artigo." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const { data, error } = await auth.admin
          .from("cm_knowledge_base")
          .update({
            is_active: Boolean(body.is_active),
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao atualizar artigo." }, 500);
        return jsonResponse(req, { data, error: null });
      }
      if (req.method === "DELETE" && id) {
        await auth.admin.from("cm_knowledge_base").delete().eq("id", id).eq("tenant_id", auth.tenantId);
        return jsonResponse(req, { data: { deleted: true }, error: null });
      }
    }

    // 5-Node Workflow update
    if (resource === "workflow" && req.method === "PUT") {
      const body = await req.json().catch(() => ({}));
      const { data, error } = await auth.admin
        .from("cm_workflows")
        .upsert(
          {
            tenant_id: auth.tenantId,
            name: String(body.name ?? "Fluxo Principal · Acompanhamento WhatsApp IA").slice(0, 100),
            is_active: body.is_active !== false,
            nodes: Array.isArray(body.nodes) ? body.nodes : [],
            edges: Array.isArray(body.edges) ? body.edges : [],
            updated_at: new Date().toISOString(),
          },
          { onConflict: "tenant_id" },
        )
        .select("*")
        .single();
      if (error) return jsonResponse(req, { data: null, error: "Erro ao salvar fluxo." }, 500);
      return jsonResponse(req, { data, error: null });
    }

    return jsonResponse(req, { data: null, error: "Recurso não encontrado." }, 404);
  } catch {
    return jsonResponse(req, { data: null, error: "Erro interno no módulo de IA." }, 500);
  }
});
