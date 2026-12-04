import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDaySummarySpeechText,
  buildMedicationSpeechText,
  classifyTimeOfDay,
  computeCupsProgress,
  formatPlainPortugueseDate,
  getNextElderMedication,
  groupScheduleByPeriod,
  normalizeAccessibilityProfile,
  validateTutorPin,
} from "./accessibility";
import type { DailyDoseSlot } from "./careMetrics";

function makeSlot(id: string, time: string, status: DailyDoseSlot["status"], name = "Losartana"): DailyDoseSlot {
  return {
    key: `${id}-${time}`,
    medication: {
      id,
      tenant_id: "t1",
      elder_id: "e1",
      name,
      dosage: "50 mg (1 comprimido)",
      form: "comprimido",
      schedule_times: [time],
      frequency_label: "Diário",
      instructions: "Tomar com água",
      stock_quantity: 20,
      stock_alert_threshold: 5,
      prescriber_name: "Dr. Roberto",
      is_active: true,
    },
    scheduledDate: "2026-11-26",
    scheduledTime: time,
    status,
  };
}

test("normalizeAccessibilityProfile enforces valid scale and cup ml bounds", () => {
  const def = normalizeAccessibilityProfile(null);
  assert.equal(def.textScale, "large");
  assert.equal(def.cupMl, 250);
  assert.equal(def.voiceEnabled, true);

  const custom = normalizeAccessibilityProfile({
    textScale: "xlarge",
    highContrast: true,
    voiceEnabled: false,
    reducedMotion: true,
    cupMl: 9999,
  });
  assert.equal(custom.textScale, "xlarge");
  assert.equal(custom.highContrast, true);
  assert.equal(custom.voiceEnabled, false);
  assert.equal(custom.reducedMotion, true);
  assert.equal(custom.cupMl, 250);
});

test("validateTutorPin accepts 4 to 6 digits and rejects invalid formats", () => {
  assert.equal(validateTutorPin("1234").valid, true);
  assert.equal(validateTutorPin("987654").valid, true);
  assert.equal(validateTutorPin("123").valid, false);
  assert.equal(validateTutorPin("12ab").valid, false);
  assert.equal(validateTutorPin("1234567").valid, false);
});

test("classifyTimeOfDay and groupScheduleByPeriod organize doses into Manhã, Tarde, and Noite", () => {
  assert.equal(classifyTimeOfDay("08:00"), "manha");
  assert.equal(classifyTimeOfDay("13:30"), "tarde");
  assert.equal(classifyTimeOfDay("20:00"), "noite");
  assert.equal(classifyTimeOfDay("02:00"), "noite");

  const groups = groupScheduleByPeriod([
    makeSlot("m1", "08:00", "taken"),
    makeSlot("m2", "14:00", "overdue", "Metformina"),
    makeSlot("m3", "20:00", "pending", "Losartana"),
  ]);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].title, "Manhã");
  assert.equal(groups[0].takenCount, 1);
  assert.equal(groups[1].title, "Tarde");
  assert.equal(groups[2].title, "Noite");
});

test("getNextElderMedication prioritizes overdue doses over pending doses", () => {
  const overdue = makeSlot("m2", "12:00", "overdue", "Metformina");
  const pending = makeSlot("m3", "20:00", "pending", "Losartana");
  const taken = makeSlot("m1", "08:00", "taken", "Vitamina D");

  assert.equal(getNextElderMedication([taken, pending, overdue])?.medication.name, "Metformina");
  assert.equal(getNextElderMedication([taken, pending])?.medication.name, "Losartana");
  assert.equal(getNextElderMedication([taken]), null);
});

test("computeCupsProgress converts ml into intuitive elder-friendly cup goals", () => {
  const mid = computeCupsProgress(1000, 2000, 250);
  assert.equal(mid.cupsDrunk, 4);
  assert.equal(mid.cupsGoal, 8);
  assert.equal(mid.cupsRemaining, 4);
  assert.equal(mid.percent, 50);

  const done = computeCupsProgress(2200, 2000, 250);
  assert.equal(done.cupsRemaining, 0);
  assert.equal(done.percent, 100);
  assert.ok(done.encouragement.includes("Parabéns"));
});

test("speech and date formatters produce clear natural Portuguese phrases", () => {
  const slot = makeSlot("m1", "12:30", "overdue", "Metformina XR");
  const speech = buildMedicationSpeechText(slot);
  assert.ok(speech.includes("Metformina XR"));
  assert.ok(speech.includes("12:30"));
  assert.ok(speech.includes("está na hora"));

  const summary = buildDaySummarySpeechText({
    elderFirstName: "Dona Maria",
    nextMedication: slot,
    pendingCount: 2,
    cupsDrunk: 4,
    cupsGoal: 8,
  });
  assert.ok(summary.includes("Olá, Dona Maria"));
  assert.ok(summary.includes("4 de 8 copos"));

  const formatted = formatPlainPortugueseDate("2026-11-29T10:30:00");
  assert.ok(formatted.includes("10:30"));
});
