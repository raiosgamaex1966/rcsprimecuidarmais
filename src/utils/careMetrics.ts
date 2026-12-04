import type {
  Appointment,
  ElderProfile,
  Medication,
  MedicationLog,
  WaterLog,
} from "../types/care";

export type DoseSlotStatus = "taken" | "skipped" | "overdue" | "pending";

export interface DailyDoseSlot {
  key: string;
  medication: Medication;
  scheduledDate: string;
  scheduledTime: string;
  status: DoseSlotStatus;
  log?: MedicationLog;
}

export interface DailyAdherenceSummary {
  slots: DailyDoseSlot[];
  total: number;
  taken: number;
  skipped: number;
  overdue: number;
  pending: number;
  adherencePercent: number;
  nextDose: DailyDoseSlot | null;
}

export function toMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildDailyMedicationSchedule(params: {
  medications: Medication[];
  logs: MedicationLog[];
  dateKey: string;
  nowTimeHHMM: string;
  graceMinutes?: number;
}): DailyAdherenceSummary {
  const grace = params.graceMinutes ?? 30;
  const nowMinutes = toMinutes(params.nowTimeHHMM);
  const slots: DailyDoseSlot[] = [];

  for (const med of params.medications) {
    if (!med.is_active) continue;
    for (const scheduledTime of med.schedule_times) {
      const matchedLog = params.logs.find(
        (l) =>
          l.medication_id === med.id &&
          l.scheduled_date === params.dateKey &&
          l.scheduled_time === scheduledTime,
      );

      let status: DoseSlotStatus = "pending";
      if (matchedLog) {
        status = matchedLog.status === "skipped" ? "skipped" : "taken";
      } else if (nowMinutes > toMinutes(scheduledTime) + grace) {
        status = "overdue";
      }

      slots.push({
        key: `${med.id}__${params.dateKey}__${scheduledTime}`,
        medication: med,
        scheduledDate: params.dateKey,
        scheduledTime,
        status,
        log: matchedLog,
      });
    }
  }

  slots.sort((a, b) => toMinutes(a.scheduledTime) - toMinutes(b.scheduledTime));

  const taken = slots.filter((s) => s.status === "taken").length;
  const skipped = slots.filter((s) => s.status === "skipped").length;
  const overdue = slots.filter((s) => s.status === "overdue").length;
  const pending = slots.filter((s) => s.status === "pending").length;
  const total = slots.length;
  const adherencePercent = total === 0 ? 100 : Math.round((taken / total) * 100);
  const nextDose =
    slots.find((s) => s.status === "overdue") ??
    slots.find((s) => s.status === "pending") ??
    null;

  return { slots, total, taken, skipped, overdue, pending, adherencePercent, nextDose };
}

export interface HydrationSummary {
  todayMl: number;
  goalMl: number;
  percent: number;
  remainingMl: number;
  cupsEquivalent: number;
}

export function computeHydrationProgress(
  waterLogs: WaterLog[],
  dateKey: string,
  goalMl = 2000,
): HydrationSummary {
  const safeGoal = Math.max(500, goalMl);
  const todayMl = waterLogs
    .filter((w) => getLocalDateKey(new Date(w.logged_at)) === dateKey)
    .reduce((sum, w) => sum + Number(w.amount_ml || 0), 0);

  const percent = Math.min(100, Math.round((todayMl / safeGoal) * 100));
  const remainingMl = Math.max(0, safeGoal - todayMl);
  const cupsEquivalent = Math.round((todayMl / 250) * 10) / 10;

  return { todayMl, goalMl: safeGoal, percent, remainingMl, cupsEquivalent };
}

export interface DailySeriesPoint {
  dateKey: string;
  label: string;
  adherencePct: number;
  waterMl: number;
  dosesTaken: number;
  dosesExpected: number;
}

export function buildWeeklyCareSeries(params: {
  medications: Medication[];
  medicationLogs: MedicationLog[];
  waterLogs: WaterLog[];
  referenceDate?: Date;
  days?: number;
}): DailySeriesPoint[] {
  const days = params.days ?? 7;
  const ref = params.referenceDate ?? new Date();
  const activeMeds = params.medications.filter((m) => m.is_active);
  const expectedPerDay = activeMeds.reduce((sum, m) => sum + m.schedule_times.length, 0);
  const weekLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  const points: DailySeriesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(ref);
    d.setDate(ref.getDate() - i);
    const key = getLocalDateKey(d);
    const taken = params.medicationLogs.filter(
      (l) => l.scheduled_date === key && (l.status === "taken" || l.status === "late"),
    ).length;
    const waterMl = params.waterLogs
      .filter((w) => getLocalDateKey(new Date(w.logged_at)) === key)
      .reduce((sum, w) => sum + Number(w.amount_ml || 0), 0);
    const adherencePct =
      expectedPerDay === 0 ? 100 : Math.min(100, Math.round((taken / expectedPerDay) * 100));

    points.push({
      dateKey: key,
      label: `${weekLabels[d.getDay()]} ${String(d.getDate()).padStart(2, "0")}`,
      adherencePct,
      waterMl,
      dosesTaken: taken,
      dosesExpected: expectedPerDay,
    });
  }
  return points;
}

export function calculateAgeYears(birthDate: string | null | undefined, refDate = new Date()): number | null {
  if (!birthDate) return null;
  const birth = new Date(`${birthDate}T12:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  let age = refDate.getFullYear() - birth.getFullYear();
  const mDiff = refDate.getMonth() - birth.getMonth();
  if (mDiff < 0 || (mDiff === 0 && refDate.getDate() < birth.getDate())) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function generateClinicalReportCsv(params: {
  elder: ElderProfile;
  medications: Medication[];
  medicationLogs: MedicationLog[];
  waterLogs: WaterLog[];
  appointments: Appointment[];
}): string {
  const escapeCsv = (val: string | number | null | undefined) => {
    const s = String(val ?? "").replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows: string[] = [
    ["Seção", "Data/Horário", "Item", "Detalhe / Dosagem", "Status / Valor", "Registrado por"].map(escapeCsv).join(","),
  ];

  const medMap = new Map(params.medications.map((m) => [m.id, m]));
  for (const log of params.medicationLogs) {
    const med = medMap.get(log.medication_id);
    rows.push(
      [
        "Medicamento",
        `${log.scheduled_date} ${log.scheduled_time}`,
        med?.name ?? "Medicamento",
        med?.dosage ?? "",
        log.status === "taken" ? "Tomado" : log.status === "late" ? "Tomado com atraso" : "Pulado",
        log.recorded_by_name,
      ]
        .map(escapeCsv)
        .join(","),
    );
  }

  for (const water of params.waterLogs) {
    rows.push(
      [
        "Hidratação",
        new Date(water.logged_at).toLocaleString("pt-BR"),
        water.container_label,
        `${water.amount_ml} ml`,
        "Registrado",
        water.recorded_by_name,
      ]
        .map(escapeCsv)
        .join(","),
    );
  }

  for (const appt of params.appointments) {
    rows.push(
      [
        "Consulta",
        new Date(appt.appointment_at).toLocaleString("pt-BR"),
        `${appt.specialty} — ${appt.doctor_name}`,
        appt.clinic_name,
        appt.status === "completed" ? "Realizada" : appt.status === "cancelled" ? "Cancelada" : "Agendada",
        appt.companion_name || params.elder.full_name,
      ]
        .map(escapeCsv)
        .join(","),
    );
  }

  return rows.join("\n");
}
