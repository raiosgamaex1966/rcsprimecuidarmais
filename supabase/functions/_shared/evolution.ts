// Evolution API v2/v1 safe client with SSRF protection, read-only fetchInstances, and Anti-Ban enforcement
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sanitizePhoneNumber } from "./phone.ts";
import {
  clampAntiBanSettings,
  computeTypingDelayMs,
  evaluateAntiBanGuard,
  resolveSpintax,
  type AntiBanSettings,
} from "./antiban.ts";

export function validateEvolutionBaseUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = String(rawUrl ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) {
    return { valid: false, normalized: "", error: "URL base da Evolution API não informada." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalized: "", error: "URL base inválida. Use https://seu-servidor-evolution." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, normalized: "", error: "Apenas protocolos HTTP ou HTTPS são permitidos." };
  }

  const host = parsed.hostname.toLowerCase();
  const blockedPatterns = [
    /^localhost$/i,
    /^127\./,
    /^10\./,
    /^192\.168\./,
    /^169\.254\./,
    /^0\.0\.0\.0$/,
    /^172\.(1[6-9]|2\d|3[0-1])\./,
    /^\[?::1\]?$/,
    /^\[?fc/i,
    /^\[?fd/i,
    /^\[?fe80/i,
    /\.local$/i,
    /\.internal$/i,
  ];

  if (blockedPatterns.some((rx) => rx.test(host))) {
    return { valid: false, normalized: "", error: "Endereço privado ou local bloqueado por segurança." };
  }

  return { valid: true, normalized: parsed.origin + parsed.pathname.replace(/\/+$/, "") };
}

export interface EvolutionInstanceSummary {
  instanceName: string;
  status: string;
  ownerJid: string;
  profileName: string;
}

/**
 * Strictly READ-ONLY listing of Evolution API instances (compatible with v1 and v2).
 */
export async function listEvolutionInstancesReadOnly(
  baseUrl: string,
  apiKey: string,
): Promise<{ instances: EvolutionInstanceSummary[]; error?: string }> {
  const urlCheck = validateEvolutionBaseUrl(baseUrl);
  if (!urlCheck.valid) {
    return { instances: [], error: urlCheck.error };
  }
  if (!apiKey.trim()) {
    return { instances: [], error: "API Key da Evolution API não configurada." };
  }

  try {
    const resp = await fetch(`${urlCheck.normalized}/instance/fetchInstances`, {
      method: "GET",
      headers: {
        apikey: apiKey.trim(),
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (!resp.ok) {
      return { instances: [], error: `Servidor Evolution retornou status ${resp.status}.` };
    }

    const rawJson = await resp.json();
    const rawList = Array.isArray(rawJson)
      ? rawJson
      : Array.isArray(rawJson?.instances)
        ? rawJson.instances
        : [];

    const instances: EvolutionInstanceSummary[] = rawList
      .map((item: Record<string, unknown>) => {
        const inst = (item?.instance as Record<string, unknown>) ?? item;
        return {
          instanceName: String(inst?.instanceName ?? inst?.name ?? "").trim(),
          status: String(inst?.status ?? inst?.connectionStatus ?? "unknown"),
          ownerJid: String(inst?.owner ?? inst?.ownerJid ?? ""),
          profileName: String(inst?.profileName ?? ""),
        };
      })
      .filter((i: EvolutionInstanceSummary) => i.instanceName.length > 0);

    return { instances };
  } catch {
    return { instances: [], error: "Não foi possível conectar ao servidor Evolution API dentro do tempo limite." };
  }
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? "");
}

export async function getAntiBanQuotaUsage(
  admin: SupabaseClient,
  tenantId: string,
): Promise<{ sent_last_hour: number; sent_today: number }> {
  const now = Date.now();
  const oneHourAgo = new Date(now - 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  const [hourRes, dayRes] = await Promise.all([
    admin
      .from("cm_messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("direction", "outbound")
      .eq("status", "sent")
      .gte("created_at", oneHourAgo),
    admin
      .from("cm_messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("direction", "outbound")
      .eq("status", "sent")
      .gte("created_at", oneDayAgo),
  ]);

  return {
    sent_last_hour: hourRes.count ?? 0,
    sent_today: dayRes.count ?? 0,
  };
}

export async function dispatchEvolutionText(params: {
  admin: SupabaseClient;
  tenantId: string;
  phoneRaw: string;
  message: string;
  eventType: "manual" | "bulk" | "med_taken" | "med_missed" | "emergency" | "appointment" | "ai_reply";
  elderId?: string | null;
  caregiverId?: string | null;
  delayAppliedMs?: number;
  maxRetries?: number;
}): Promise<{
  ok: boolean;
  status: "sent" | "failed" | "skipped_antiban";
  messageId?: string;
  phoneSanitized?: string;
  attempts: number;
  antibanReason?: string;
  error?: string;
}> {
  const phoneCheck = sanitizePhoneNumber(params.phoneRaw);
  if (!phoneCheck.valid || !phoneCheck.sanitized) {
    return { ok: false, status: "failed", attempts: 0, error: phoneCheck.error || "Telefone inválido." };
  }

  const { data: cfg } = await params.admin
    .from("cm_evolution_config")
    .select("*")
    .eq("tenant_id", params.tenantId)
    .maybeSingle();

  if (!cfg?.base_url || !cfg?.api_key || !cfg?.selected_instance) {
    return {
      ok: false,
      status: "failed",
      phoneSanitized: phoneCheck.sanitized,
      attempts: 0,
      error: "Evolution API ainda não configurada (informe URL, API Key e instância no painel).",
    };
  }

  const urlCheck = validateEvolutionBaseUrl(cfg.base_url);
  if (!urlCheck.valid) {
    return { ok: false, status: "failed", phoneSanitized: phoneCheck.sanitized, attempts: 0, error: urlCheck.error };
  }

  const antiBan: AntiBanSettings = clampAntiBanSettings(cfg);
  const usage = await getAntiBanQuotaUsage(params.admin, params.tenantId);

  let alreadySentRecently = false;
  if (params.eventType === "bulk" && antiBan.dedup_window_hours > 0) {
    const dedupCutoff = new Date(Date.now() - antiBan.dedup_window_hours * 3600 * 1000).toISOString();
    const { count } = await params.admin
      .from("cm_messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", params.tenantId)
      .eq("phone_sanitized", phoneCheck.sanitized)
      .eq("event_type", "bulk")
      .eq("status", "sent")
      .gte("created_at", dedupCutoff);
    alreadySentRecently = (count ?? 0) > 0;
  }

  const guard = evaluateAntiBanGuard({
    settings: antiBan,
    sentLastHour: usage.sent_last_hour,
    sentToday: usage.sent_today,
    isBulk: params.eventType === "bulk",
    isEmergency: params.eventType === "emergency",
    alreadySentRecently,
  });

  const finalMessage = antiBan.spintax_enabled ? resolveSpintax(params.message) : params.message;

  if (!guard.allowed) {
    const { data: logRow } = await params.admin
      .from("cm_messages")
      .insert({
        tenant_id: params.tenantId,
        elder_id: params.elderId ?? null,
        caregiver_id: params.caregiverId ?? null,
        direction: "outbound",
        event_type: params.eventType,
        message: finalMessage,
        phone_sanitized: phoneCheck.sanitized,
        instance_name: cfg.selected_instance,
        status: "skipped_antiban",
        delay_applied_ms: params.delayAppliedMs ?? 0,
        antiban_reason: guard.reason ?? "Bloqueado pela política Anti-Ban.",
        attempts: 0,
      })
      .select("id")
      .single();

    return {
      ok: false,
      status: "skipped_antiban",
      messageId: logRow?.id,
      phoneSanitized: phoneCheck.sanitized,
      attempts: 0,
      antibanReason: guard.reason,
      error: guard.reason,
    };
  }

  const typingMs = antiBan.simulate_typing ? computeTypingDelayMs(finalMessage) : 0;
  const endpoint = `${urlCheck.normalized}/message/sendText/${encodeURIComponent(cfg.selected_instance)}`;
  const retries = Math.min(3, Math.max(1, Math.round(params.maxRetries ?? 2)));

  let sent = false;
  let attempts = 0;
  let lastError = "";

  for (let i = 1; i <= retries; i++) {
    attempts = i;
    try {
      const v2Payload: Record<string, unknown> = {
        number: phoneCheck.sanitized,
        text: finalMessage,
      };
      if (typingMs > 0) {
        v2Payload.delay = typingMs;
      }

      let resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: String(cfg.api_key).trim(),
        },
        body: JSON.stringify(v2Payload),
        signal: AbortSignal.timeout(12_000),
      });

      // Automatic Evolution API v1 fallback
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        if (resp.status === 400 && /textMessage|options|property/i.test(errBody)) {
          resp = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: String(cfg.api_key).trim(),
            },
            body: JSON.stringify({
              number: phoneCheck.sanitized,
              options: {
                delay: typingMs > 0 ? typingMs : 1200,
                presence: "composing",
              },
              textMessage: { text: finalMessage },
            }),
            signal: AbortSignal.timeout(12_000),
          });
        } else {
          lastError = `HTTP ${resp.status}: ${errBody.slice(0, 120)}`;
        }
      }

      if (resp.ok) {
        sent = true;
        break;
      } else if (!lastError) {
        lastError = `HTTP ${resp.status}`;
      }
    } catch {
      lastError = "Timeout ou falha de conexão com a Evolution API.";
    }

    if (i < retries) {
      await new Promise((r) => setTimeout(r, 400 * i));
    }
  }

  const { data: logRow } = await params.admin
    .from("cm_messages")
    .insert({
      tenant_id: params.tenantId,
      elder_id: params.elderId ?? null,
      caregiver_id: params.caregiverId ?? null,
      direction: "outbound",
      event_type: params.eventType,
      message: finalMessage,
      phone_sanitized: phoneCheck.sanitized,
      instance_name: cfg.selected_instance,
      status: sent ? "sent" : "failed",
      error_detail: sent ? null : lastError.slice(0, 140),
      delay_applied_ms: params.delayAppliedMs ?? typingMs,
      attempts,
    })
    .select("id")
    .single();

  return {
    ok: sent,
    status: sent ? "sent" : "failed",
    messageId: logRow?.id,
    phoneSanitized: phoneCheck.sanitized,
    attempts,
    error: sent ? undefined : lastError,
  };
}
