// OpenAI Chat Completions integration for CuidarMais Senior Care WhatsApp Assistant (Deno Edge)

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export const ALLOWED_OPENAI_MODELS = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"] as const;

export function buildCareSystemPrompt(params: {
  tenantName: string;
  agent: Record<string, unknown>;
  elders: Array<Record<string, unknown>>;
  medications: Array<Record<string, unknown>>;
  todayLogs: Array<Record<string, unknown>>;
  todayWaterMl: number;
  appointments: Array<Record<string, unknown>>;
  knowledge: Array<{ title: string; category: string; content: string }>;
}): string {
  const elderLines = params.elders.map((e) => {
    const parts = [
      `Nome: ${e.full_name}`,
      e.blood_type ? `Tipo Sanguíneo: ${e.blood_type}` : "",
      e.allergies ? `Alergias: ${e.allergies}` : "",
      e.chronic_conditions ? `Condições: ${e.chronic_conditions}` : "",
      `Meta diária de água: ${e.daily_water_goal_ml ?? 2000} ml`,
    ].filter(Boolean);
    return `- ${parts.join(" | ")}`;
  });

  const medLines = params.medications.map((m) => {
    const times = Array.isArray(m.schedule_times) ? m.schedule_times.join(", ") : "";
    const takenCount = params.todayLogs.filter(
      (l) => l.medication_id === m.id && l.status === "taken",
    ).length;
    return `- ${m.name} (${m.dosage}) · Horários: ${times} · Doses confirmadas hoje: ${takenCount}/${Array.isArray(m.schedule_times) ? m.schedule_times.length : 1} · Instruções: ${m.instructions || "conforme receita"}`;
  });

  const apptLines = params.appointments.slice(0, 6).map((a) => {
    return `- ${a.specialty} com ${a.doctor_name} em ${a.appointment_at} (${a.clinic_name || "Clínica"}) — Status: ${a.status}`;
  });

  const kbLines = params.knowledge.map((k) => `[${k.category.toUpperCase()}] ${k.title}: ${k.content}`);

  return [
    `Você é ${params.agent.agent_name || "Clara · Assistente CuidarMais"} do espaço de cuidado "${params.tenantName}".`,
    `Tom de voz: ${params.agent.tone || "Acolhedora, clara e objetiva"}.`,
    String(params.agent.system_prompt || ""),
    "",
    "=== PERFIL DO(S) IDOSO(S) ===",
    elderLines.join("\n") || "Nenhum perfil cadastrado ainda.",
    "",
    "=== MEDICAMENTOS ATIVOS & STATUS DE HOJE ===",
    medLines.join("\n") || "Nenhum medicamento cadastrado.",
    "",
    `=== HIDRATAÇÃO DE HOJE ===\nTotal consumido hoje: ${params.todayWaterMl} ml.`,
    "",
    "=== PRÓXIMAS CONSULTAS MÉDICAS ===",
    apptLines.join("\n") || "Nenhuma consulta agendada.",
    "",
    kbLines.length > 0 ? "=== BASE DE CONHECIMENTO DO CUIDADO ===\n" + kbLines.join("\n") : "",
    "",
    "=== INSTRUÇÕES DE SEGURANÇA E AÇÃO ===",
    "Responda em português do Brasil de forma concisa, acolhedora e fácil de ler no WhatsApp.",
    "Use EXCLUSIVAMENTE os dados reais acima. Jamais prescreva medicamentos ou substitua atendimento médico.",
    "Se um familiar/idoso confirmar explicitamente que tomou um medicamento específico da lista acima ou bebeu água agora, você pode incluir no final da resposta um bloco estruturado:",
    '<CARE_ACTION>{"type":"log_water","amount_ml":250}</CARE_ACTION> ou <CARE_ACTION>{"type":"log_medication","medication_name":"Losartana","scheduled_time":"08:00"}</CARE_ACTION>',
    "Só emita <CARE_ACTION> quando houver confirmação explícita na mensagem atual.",
  ].join("\n");
}

export async function runOpenAiTurn(params: {
  apiKey: string;
  model: string;
  temperature: number;
  systemPrompt: string;
  history: ChatTurn[];
}): Promise<{ reply: string; careAction: Record<string, unknown> | null }> {
  const safeModel = ALLOWED_OPENAI_MODELS.includes(params.model as typeof ALLOWED_OPENAI_MODELS[number])
    ? params.model
    : "gpt-4o-mini";

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: safeModel,
      temperature: Number.isFinite(params.temperature) ? Math.min(1, Math.max(0, params.temperature)) : 0.4,
      messages: [
        { role: "system", content: params.systemPrompt },
        ...params.history.slice(-12),
      ],
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!resp.ok) {
    throw new Error(`OpenAI HTTP ${resp.status}`);
  }

  const data = await resp.json();
  const rawReply = String(data?.choices?.[0]?.message?.content ?? "").trim();

  let careAction: Record<string, unknown> | null = null;
  let cleanReply = rawReply;
  const match = rawReply.match(/<CARE_ACTION>([\s\S]*?)<\/CARE_ACTION>/);
  if (match && match[1]) {
    try {
      careAction = JSON.parse(match[1].trim());
    } catch {
      careAction = null;
    }
    cleanReply = rawReply.replace(/<CARE_ACTION>[\s\S]*?<\/CARE_ACTION>/, "").trim();
  }

  return {
    reply: cleanReply || "Olá! Como posso ajudar no acompanhamento de hoje?",
    careAction,
  };
}
