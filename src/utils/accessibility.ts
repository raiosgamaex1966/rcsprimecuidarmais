import type { DailyDoseSlot } from "./careMetrics";

export type AccessibilityTextScale = "normal" | "large" | "xlarge";
export type PortalView = "elder" | "tutor";
export type DayPeriodKey = "manha" | "tarde" | "noite";

export interface ElderAccessibilityProfile {
  textScale: AccessibilityTextScale;
  highContrast: boolean;
  voiceEnabled: boolean;
  reducedMotion: boolean;
  cupMl: number;
}

export const DEFAULT_ACCESSIBILITY_PROFILE: ElderAccessibilityProfile = {
  textScale: "large",
  highContrast: false,
  voiceEnabled: true,
  reducedMotion: false,
  cupMl: 250,
};

export function normalizeAccessibilityProfile(
  input?: Partial<ElderAccessibilityProfile> | null,
): ElderAccessibilityProfile {
  const rawScale = input?.textScale;
  const textScale: AccessibilityTextScale =
    rawScale === "normal" || rawScale === "large" || rawScale === "xlarge"
      ? rawScale
      : DEFAULT_ACCESSIBILITY_PROFILE.textScale;

  const rawCup = Number(input?.cupMl);
  const cupMl =
    Number.isFinite(rawCup) && rawCup >= 100 && rawCup <= 600
      ? Math.round(rawCup)
      : DEFAULT_ACCESSIBILITY_PROFILE.cupMl;

  return {
    textScale,
    highContrast: Boolean(input?.highContrast),
    voiceEnabled: input?.voiceEnabled !== false,
    reducedMotion: Boolean(input?.reducedMotion),
    cupMl,
  };
}

export function validateTutorPin(pin: string): { valid: boolean; error?: string } {
  const clean = pin.trim();
  if (!/^\d{4,6}$/.test(clean)) {
    return {
      valid: false,
      error: "Digite um código numérico com 4 a 6 números (exemplo: 1234).",
    };
  }
  return { valid: true };
}

export function classifyTimeOfDay(timeHHMM: string): DayPeriodKey {
  const hour = Number(timeHHMM.split(":")[0]);
  if (!Number.isFinite(hour)) return "manha";
  if (hour >= 5 && hour < 12) return "manha";
  if (hour >= 12 && hour < 18) return "tarde";
  return "noite";
}

export interface PeriodMedicationGroup {
  key: DayPeriodKey;
  title: string;
  subtitle: string;
  slots: DailyDoseSlot[];
  takenCount: number;
}

export function groupScheduleByPeriod(slots: DailyDoseSlot[]): PeriodMedicationGroup[] {
  const buckets: Record<DayPeriodKey, DailyDoseSlot[]> = {
    manha: [],
    tarde: [],
    noite: [],
  };

  for (const slot of slots) {
    buckets[classifyTimeOfDay(slot.scheduledTime)].push(slot);
  }

  const definitions: Array<{ key: DayPeriodKey; title: string; subtitle: string }> = [
    { key: "manha", title: "Manhã", subtitle: "Ao acordar e café da manhã" },
    { key: "tarde", title: "Tarde", subtitle: "Almoço e lanche da tarde" },
    { key: "noite", title: "Noite", subtitle: "Jantar e antes de dormir" },
  ];

  return definitions
    .map((def) => ({
      ...def,
      slots: buckets[def.key],
      takenCount: buckets[def.key].filter((s) => s.status === "taken").length,
    }))
    .filter((group) => group.slots.length > 0);
}

export function getNextElderMedication(slots: DailyDoseSlot[]): DailyDoseSlot | null {
  const overdue = slots.find((s) => s.status === "overdue");
  if (overdue) return overdue;
  const pending = slots.find((s) => s.status === "pending");
  if (pending) return pending;
  return null;
}

export interface CupsProgressSummary {
  cupsDrunk: number;
  cupsGoal: number;
  cupsRemaining: number;
  percent: number;
  cupMl: number;
  totalMl: number;
  goalMl: number;
  encouragement: string;
}

export function computeCupsProgress(
  totalMl: number,
  goalMl: number,
  cupMl = 250,
): CupsProgressSummary {
  const safeCup = Math.min(600, Math.max(100, Math.round(cupMl || 250)));
  const safeGoal = Math.max(safeCup, Math.round(goalMl || 2000));
  const safeTotal = Math.max(0, Math.round(totalMl || 0));

  const cupsGoal = Math.max(1, Math.round(safeGoal / safeCup));
  const cupsDrunk = Math.floor(safeTotal / safeCup);
  const cupsRemaining = Math.max(0, cupsGoal - cupsDrunk);
  const percent = Math.min(100, Math.round((safeTotal / safeGoal) * 100));

  let encouragement = "Toque no botão azul toda vez que beber um copo de água.";
  if (cupsRemaining === 0) {
    encouragement = "Parabéns! Você já bebeu toda a água combinada para hoje!";
  } else if (cupsRemaining === 1) {
    encouragement = "Falta só 1 copo de água para completar o dia de hoje!";
  } else if (percent >= 50) {
    encouragement = `Muito bem! Já foram ${cupsDrunk} copos hoje. Faltam ${cupsRemaining} copos.`;
  } else if (cupsDrunk > 0) {
    encouragement = `Ótimo começo! Você bebeu ${cupsDrunk} ${cupsDrunk === 1 ? "copo" : "copos"} hoje.`;
  }

  return {
    cupsDrunk,
    cupsGoal,
    cupsRemaining,
    percent,
    cupMl: safeCup,
    totalMl: safeTotal,
    goalMl: safeGoal,
    encouragement,
  };
}

export function formatPlainPortugueseDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Data a confirmar";
  const weekdayAndDate = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  const time = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  const cleanDate = weekdayAndDate.charAt(0).toUpperCase() + weekdayAndDate.slice(1);
  return `${cleanDate}, às ${time}`;
}

export function buildMedicationSpeechText(slot: DailyDoseSlot): string {
  const statusPhrase =
    slot.status === "taken"
      ? "Este remédio já foi tomado hoje."
      : slot.status === "overdue"
        ? "Atenção: está na hora de tomar este remédio."
        : "Este remédio está marcado para mais tarde.";
  const instructions = slot.medication.instructions
    ? ` Orientação: ${slot.medication.instructions}.`
    : "";
  return `Remédio ${slot.medication.name}, dose ${slot.medication.dosage}, horário ${slot.scheduledTime}. ${statusPhrase}${instructions}`;
}

export function buildDaySummarySpeechText(params: {
  elderFirstName: string;
  nextMedication: DailyDoseSlot | null;
  pendingCount: number;
  cupsDrunk: number;
  cupsGoal: number;
}): string {
  const greeting = `Olá, ${params.elderFirstName}!`;
  const medPart = params.nextMedication
    ? `Seu próximo remédio é ${params.nextMedication.medication.name}, às ${params.nextMedication.scheduledTime}.`
    : params.pendingCount === 0
      ? "Você já tomou todos os seus remédios de hoje. Parabéns!"
      : `Você tem ${params.pendingCount} remédios para hoje.`;
  const waterPart = `Hoje você bebeu ${params.cupsDrunk} de ${params.cupsGoal} copos de água.`;
  return `${greeting} ${medPart} ${waterPart} Se precisar de ajuda, toque no botão vermelho de emergência.`;
}

// ---------------------------------------------------------------------------
// Browser Web Speech API (pt-BR Read-Aloud Engine for Visual Accessibility)
// ---------------------------------------------------------------------------
export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore speech errors in headless environments
  }
}

export function speakPortuguese(text: string, onEnd?: () => void): boolean {
  if (!isSpeechSupported() || !text.trim()) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = "pt-BR";
    utterance.rate = 0.9; // Calmer, clearer cadence for older adults
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const ptVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("pt-br")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("pt"));
    if (ptVoice) utterance.voice = ptVoice;

    if (onEnd) {
      utterance.onend = onEnd;
      utterance.onerror = onEnd;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
