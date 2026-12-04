import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDailyMedicationSchedule,
  buildWeeklyCareSeries,
  calculateAgeYears,
  computeHydrationProgress,
  generateClinicalReportCsv,
} from "./careMetrics";
import type { ElderProfile, Medication, MedicationLog, WaterLog } from "../types/care";

const sampleMed: Medication = {
  id: "med-1",
  tenant_id: "t-1",
  elder_id: "e-1",
  name: "Losartana Potássica",
  dosage: "50 mg",
  form: "comprimido",
  schedule_times: ["08:00", "20:00"],
  frequency_label: "12 em 12 horas",
  instructions: "Tomar com água após refeição",
  stock_quantity: 20,
  stock_alert_threshold: 5,
  prescriber_name: "Dr. Carlos Mendes",
  is_active: true,
};

test("buildDailyMedicationSchedule classifies taken, overdue, and pending slots accurately", () => {
  const logs: MedicationLog[] = [
    {
      id: "log-1",
      tenant_id: "t-1",
      elder_id: "e-1",
      medication_id: "med-1",
      scheduled_date: "2026-11-26",
      scheduled_time: "08:00",
      status: "taken",
      taken_at: "2026-11-26T08:05:00.000Z",
      recorded_by_name: "Dona Maria",
      recorded_by_role: "elder",
      notes: "",
    },
  ];

  const midday = buildDailyMedicationSchedule({
    medications: [sampleMed],
    logs,
    dateKey: "2026-11-26",
    nowTimeHHMM: "14:00",
  });
  assert.equal(midday.total, 2);
  assert.equal(midday.taken, 1);
  assert.equal(midday.pending, 1);
  assert.equal(midday.overdue, 0);
  assert.equal(midday.adherencePercent, 50);
  assert.equal(midday.nextDose?.scheduledTime, "20:00");

  const lateNight = buildDailyMedicationSchedule({
    medications: [sampleMed],
    logs,
    dateKey: "2026-11-26",
    nowTimeHHMM: "21:15",
  });
  assert.equal(lateNight.overdue, 1);
  assert.equal(lateNight.nextDose?.status, "overdue");
});

test("computeHydrationProgress aggregates today ml and calculates remaining goal", () => {
  const waterLogs: WaterLog[] = [
    {
      id: "w-1",
      tenant_id: "t-1",
      elder_id: "e-1",
      amount_ml: 250,
      container_label: "Copo",
      logged_at: "2026-11-26T09:00:00",
      recorded_by_name: "Dona Maria",
    },
    {
      id: "w-2",
      tenant_id: "t-1",
      elder_id: "e-1",
      amount_ml: 500,
      container_label: "Garrafa",
      logged_at: "2026-11-26T13:00:00",
      recorded_by_name: "Dona Maria",
    },
    {
      id: "w-old",
      tenant_id: "t-1",
      elder_id: "e-1",
      amount_ml: 500,
      container_label: "Ontem",
      logged_at: "2026-11-25T13:00:00",
      recorded_by_name: "Dona Maria",
    },
  ];

  const summary = computeHydrationProgress(waterLogs, "2026-11-26", 2000);
  assert.equal(summary.todayMl, 750);
  assert.equal(summary.remainingMl, 1250);
  assert.equal(summary.percent, 38);
  assert.equal(summary.cupsEquivalent, 3);
});

test("buildWeeklyCareSeries and generateClinicalReportCsv produce valid structures", () => {
  const ref = new Date("2026-11-26T12:00:00");
  const series = buildWeeklyCareSeries({
    medications: [sampleMed],
    medicationLogs: [],
    waterLogs: [],
    referenceDate: ref,
    days: 7,
  });
  assert.equal(series.length, 7);
  assert.equal(series[6].dateKey, "2026-11-26");

  const elder: ElderProfile = {
    id: "e-1",
    tenant_id: "t-1",
    full_name: "Maria Helena",
    birth_date: "1948-05-10",
    blood_type: "O+",
    allergies: "Dipirona",
    chronic_conditions: "Hipertensão",
    health_plan: "Unimed",
    emergency_instructions: "Levar receita",
    daily_water_goal_ml: 2000,
  };
  assert.equal(calculateAgeYears("1948-05-10", ref), 78);

  const csv = generateClinicalReportCsv({
    elder,
    medications: [sampleMed],
    medicationLogs: [],
    waterLogs: [],
    appointments: [],
  });
  assert.ok(csv.includes('"Seção"'));
});
