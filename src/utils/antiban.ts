import type { AntiBanSettings } from "../types/care";

export const DEFAULT_ANTIBAN_SETTINGS: AntiBanSettings = {
  antiban_enabled: true,
  delay_min_sec: 8,
  delay_max_sec: 18,
  batch_size: 10,
  batch_pause_sec: 45,
  hourly_limit: 35,
  daily_limit: 120,
  quiet_hours_enabled: true,
  quiet_start_hour: 22,
  quiet_end_hour: 8,
  simulate_typing: true,
  spintax_enabled: true,
  dedup_window_hours: 24,
};

const clampInt = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

export function clampAntiBanSettings(input: Partial<AntiBanSettings>): AntiBanSettings {
  const delayMin = clampInt(input.delay_min_sec, DEFAULT_ANTIBAN_SETTINGS.delay_min_sec, 2, 60);
  const delayMax = clampInt(input.delay_max_sec, DEFAULT_ANTIBAN_SETTINGS.delay_max_sec, delayMin, 120);
  const hourly = clampInt(input.hourly_limit, DEFAULT_ANTIBAN_SETTINGS.hourly_limit, 5, 200);
  const daily = clampInt(input.daily_limit, DEFAULT_ANTIBAN_SETTINGS.daily_limit, hourly, 1000);

  return {
    antiban_enabled: input.antiban_enabled !== false,
    delay_min_sec: delayMin,
    delay_max_sec: delayMax,
    batch_size: clampInt(input.batch_size, DEFAULT_ANTIBAN_SETTINGS.batch_size, 3, 50),
    batch_pause_sec: clampInt(input.batch_pause_sec, DEFAULT_ANTIBAN_SETTINGS.batch_pause_sec, 10, 300),
    hourly_limit: hourly,
    daily_limit: daily,
    quiet_hours_enabled: input.quiet_hours_enabled !== false,
    quiet_start_hour: clampInt(input.quiet_start_hour, DEFAULT_ANTIBAN_SETTINGS.quiet_start_hour, 0, 23),
    quiet_end_hour: clampInt(input.quiet_end_hour, DEFAULT_ANTIBAN_SETTINGS.quiet_end_hour, 0, 23),
    simulate_typing: input.simulate_typing !== false,
    spintax_enabled: input.spintax_enabled !== false,
    dedup_window_hours: clampInt(input.dedup_window_hours, DEFAULT_ANTIBAN_SETTINGS.dedup_window_hours, 0, 168),
  };
}

export function computeRandomDelayMs(minSec: number, maxSec: number, rng = Math.random): number {
  const safeMin = Math.max(1, minSec);
  const safeMax = Math.max(safeMin, maxSec);
  return Math.round((safeMin + rng() * (safeMax - safeMin)) * 1000);
}

export function computeTypingDelayMs(text: string): number {
  return Math.min(4500, Math.max(1200, Math.round(1000 + text.trim().length * 28)));
}

export function resolveSpintax(template: string, rng = Math.random): string {
  let result = template;
  const rx = /\{([^{}]+)\}/g;
  let guard = 0;
  while (rx.test(result) && guard < 8) {
    guard += 1;
    result = result.replace(rx, (full, inner: string) => {
      if (!inner.includes("|")) return full;
      const options = inner.split("|").map((s) => s.trim()).filter(Boolean);
      if (!options.length) return "";
      return options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
    });
  }
  return result;
}

export function isWithinQuietHours(currentHour: number, startHour: number, endHour: number): boolean {
  if (startHour === endHour) return false;
  return startHour > endHour
    ? currentHour >= startHour || currentHour < endHour
    : currentHour >= startHour && currentHour < endHour;
}

export interface AntiBanGuardResult {
  allowed: boolean;
  reason?: string;
}

export function evaluateAntiBanGuard(params: {
  settings: AntiBanSettings;
  sentLastHour: number;
  sentToday: number;
  isBulk: boolean;
  isEmergency?: boolean;
  alreadySentRecently?: boolean;
  currentHour?: number;
}): AntiBanGuardResult {
  if (!params.settings.antiban_enabled || params.isEmergency) {
    return { allowed: true };
  }

  if (params.sentLastHour >= params.settings.hourly_limit) {
    return {
      allowed: false,
      reason: `Limite por hora atingido (${params.sentLastHour}/${params.settings.hourly_limit}).`,
    };
  }

  if (params.sentToday >= params.settings.daily_limit) {
    return {
      allowed: false,
      reason: `Limite diário de 24h atingido (${params.sentToday}/${params.settings.daily_limit}).`,
    };
  }

  if (params.isBulk) {
    const hour = params.currentHour ?? new Date().getHours();
    if (
      params.settings.quiet_hours_enabled &&
      isWithinQuietHours(hour, params.settings.quiet_start_hour, params.settings.quiet_end_hour)
    ) {
      return {
        allowed: false,
        reason: `Horário de descanso ativo (${params.settings.quiet_start_hour}h–${params.settings.quiet_end_hour}h).`,
      };
    }

    if (params.settings.dedup_window_hours > 0 && params.alreadySentRecently) {
      return {
        allowed: false,
        reason: `Contato já recebeu campanha nas últimas ${params.settings.dedup_window_hours}h.`,
      };
    }
  }

  return { allowed: true };
}

export function estimateCampaignDurationSec(recipientCount: number, cfg: AntiBanSettings): number {
  if (recipientCount <= 1 || !cfg.antiban_enabled) return 0;
  const avgDelay = (cfg.delay_min_sec + cfg.delay_max_sec) / 2;
  const transitions = recipientCount - 1;
  const batchPauses = cfg.batch_size > 0 ? Math.floor(transitions / cfg.batch_size) : 0;
  return Math.round(transitions * avgDelay + batchPauses * cfg.batch_pause_sec);
}

export function formatDurationPT(seconds: number): string {
  if (seconds <= 0) return "Imediato";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}
