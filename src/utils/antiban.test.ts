import test from "node:test";
import assert from "node:assert/strict";
import {
  clampAntiBanSettings,
  computeRandomDelayMs,
  computeTypingDelayMs,
  DEFAULT_ANTIBAN_SETTINGS,
  estimateCampaignDurationSec,
  evaluateAntiBanGuard,
  isWithinQuietHours,
  resolveSpintax,
} from "./antiban";

test("resolveSpintax picks valid options while preserving {{nome}} variables", () => {
  const out0 = resolveSpintax("{Olá|Oi|Bom dia} {{nome}}, tudo bem?", () => 0);
  const outLast = resolveSpintax("{Olá|Oi|Bom dia} {{nome}}, tudo bem?", () => 0.99);
  assert.equal(out0, "Olá {{nome}}, tudo bem?");
  assert.equal(outLast, "Bom dia {{nome}}, tudo bem?");
});

test("computeRandomDelayMs stays strictly within [minSec, maxSec]", () => {
  assert.equal(computeRandomDelayMs(8, 18, () => 0), 8000);
  assert.equal(computeRandomDelayMs(8, 18, () => 0.5), 13000);
  assert.equal(computeRandomDelayMs(8, 18, () => 1), 18000);
});

test("computeTypingDelayMs clamps between 1200ms and 4500ms", () => {
  assert.equal(computeTypingDelayMs("Oi"), 1200);
  assert.equal(computeTypingDelayMs("a".repeat(300)), 4500);
});

test("isWithinQuietHours handles overnight (22->8) and daytime (1->6) windows", () => {
  assert.equal(isWithinQuietHours(23, 22, 8), true);
  assert.equal(isWithinQuietHours(4, 22, 8), true);
  assert.equal(isWithinQuietHours(14, 22, 8), false);
  assert.equal(isWithinQuietHours(3, 1, 6), true);
  assert.equal(isWithinQuietHours(9, 1, 6), false);
});

test("evaluateAntiBanGuard enforces hourly, daily, quiet hours, dedup, and allows emergency override", () => {
  const cfg = DEFAULT_ANTIBAN_SETTINGS;

  assert.equal(
    evaluateAntiBanGuard({ settings: cfg, sentLastHour: 35, sentToday: 40, isBulk: false }).allowed,
    false,
  );
  assert.equal(
    evaluateAntiBanGuard({ settings: cfg, sentLastHour: 10, sentToday: 120, isBulk: false }).allowed,
    false,
  );
  assert.equal(
    evaluateAntiBanGuard({
      settings: cfg,
      sentLastHour: 5,
      sentToday: 10,
      isBulk: true,
      currentHour: 23,
    }).allowed,
    false,
  );
  assert.equal(
    evaluateAntiBanGuard({
      settings: cfg,
      sentLastHour: 5,
      sentToday: 10,
      isBulk: true,
      currentHour: 14,
      alreadySentRecently: true,
    }).allowed,
    false,
  );
  assert.equal(
    evaluateAntiBanGuard({
      settings: cfg,
      sentLastHour: 100,
      sentToday: 500,
      isBulk: false,
      isEmergency: true,
    }).allowed,
    true,
  );
  assert.equal(
    evaluateAntiBanGuard({
      settings: { ...cfg, antiban_enabled: false },
      sentLastHour: 100,
      sentToday: 500,
      isBulk: true,
      currentHour: 23,
    }).allowed,
    true,
  );
});

test("clampAntiBanSettings keeps delay_min <= delay_max and hourly_limit <= daily_limit", () => {
  const clamped = clampAntiBanSettings({
    delay_min_sec: 40,
    delay_max_sec: 10,
    hourly_limit: 150,
    daily_limit: 50,
  });
  assert.equal(clamped.delay_min_sec, 40);
  assert.equal(clamped.delay_max_sec, 40);
  assert.equal(clamped.hourly_limit, 150);
  assert.equal(clamped.daily_limit, 150);
});

test("estimateCampaignDurationSec includes average delays plus batch pauses", () => {
  const sec = estimateCampaignDurationSec(11, {
    ...DEFAULT_ANTIBAN_SETTINGS,
    delay_min_sec: 10,
    delay_max_sec: 20,
    batch_size: 5,
    batch_pause_sec: 30,
  });
  // 10 transitions * 15s + 2 batch pauses * 30s = 210s
  assert.equal(sec, 210);
});
