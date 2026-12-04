// Cryptographic salted SHA-256 Tutor PIN utilities for Supabase Edge Functions (Deno)
// PINs are 4 to 6 numeric digits used strictly to prevent elders from accidentally
// entering technical Tutor settings on a shared tablet/phone.

const PIN_PATTERN = /^\d{4,6}$/;

export function isValidTutorPin(pin: string): boolean {
  return PIN_PATTERN.test(pin.trim());
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashTutorPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (!isValidTutorPin(clean)) {
    throw new Error("O PIN do tutor deve conter entre 4 e 6 números.");
  }
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const hash = await sha256Hex(`${salt}:${clean}`);
  return `v1:${salt}:${hash}`;
}

export async function verifyTutorPin(pin: string, storedHash: string | null | undefined): Promise<boolean> {
  const clean = pin.trim();
  if (!storedHash || !isValidTutorPin(clean)) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const [, salt, expected] = parts;
  const actual = await sha256Hex(`${salt}:${clean}`);
  return timingSafeEqual(actual, expected);
}
