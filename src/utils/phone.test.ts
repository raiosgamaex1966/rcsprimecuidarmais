import test from "node:test";
import assert from "node:assert/strict";
import { formatPhoneBR, sanitizePhoneNumber } from "./phone";

test("sanitizePhoneNumber normalizes valid Brazilian mobile and landline numbers", () => {
  assert.deepEqual(sanitizePhoneNumber("(11) 99999-1234"), {
    valid: true,
    sanitized: "5511999991234",
  });
  assert.deepEqual(sanitizePhoneNumber("11999991234"), {
    valid: true,
    sanitized: "5511999991234",
  });
  assert.deepEqual(sanitizePhoneNumber("1133334444"), {
    valid: true,
    sanitized: "551133334444",
  });
  assert.deepEqual(sanitizePhoneNumber("+5511999991234"), {
    valid: true,
    sanitized: "5511999991234",
  });
  assert.deepEqual(sanitizePhoneNumber("+55 (21) 9.8877-6655"), {
    valid: true,
    sanitized: "5521988776655",
  });
});

test("sanitizePhoneNumber rejects invalid DDD, missing 9 prefix, repeated digits, short or foreign numbers", () => {
  assert.equal(sanitizePhoneNumber("00999991234").valid, false);
  assert.equal(sanitizePhoneNumber("11899991234").valid, false);
  assert.equal(sanitizePhoneNumber("11999999999").valid, false);
  assert.equal(sanitizePhoneNumber("1199999").valid, false);
  assert.equal(sanitizePhoneNumber("14155552671").valid, false);
  assert.equal(sanitizePhoneNumber("").valid, false);
  assert.equal(sanitizePhoneNumber(null).valid, false);
});

test("formatPhoneBR renders human-friendly Brazilian numbers", () => {
  assert.equal(formatPhoneBR("5511999991234"), "+55 (11) 99999-1234");
  assert.equal(formatPhoneBR("551133334444"), "+55 (11) 3333-4444");
});
