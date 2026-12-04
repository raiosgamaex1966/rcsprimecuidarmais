// Shared CORS & standardized JSON response helpers for Deno Edge Functions

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allowedOriginsEnv = Deno.env.get("ALLOWED_ORIGINS") ?? "";
  const allowedList = allowedOriginsEnv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let allowOrigin = origin || "null";
  if (allowedList.length > 0) {
    allowOrigin = allowedList.includes(origin) ? origin : allowedList[0];
  } else if (!origin) {
    allowOrigin = "https://localhost:3000";
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
    "Vary": "Origin",
  };
}

export function handleCors(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: getCorsHeaders(req) });
  }
  return null;
}

export function jsonResponse(
  req: Request,
  payload: { data: unknown; error: string | null },
  status = 200,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...getCorsHeaders(req),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export function maskSecret(secret: string | null | undefined): string {
  const clean = String(secret ?? "").trim();
  if (!clean) return "";
  if (clean.length <= 4) return "••••";
  return `••••••••${clean.slice(-4)}`;
}
