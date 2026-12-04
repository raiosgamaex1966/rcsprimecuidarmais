// Exclusive Edge Function HTTP client for CuidarMais
// Zero supabase.from() calls in the browser — every business operation passes through cm-* Edge Functions.
import { getEdgeFunctionBaseUrl, getSupabaseAuthClient } from "./supabaseClient";

export interface EdgeResult<T> {
  data: T | null;
  error: string | null;
  status: number;
}

async function getAccessToken(): Promise<string | null> {
  const client = getSupabaseAuthClient();
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function invokeEdge<T>(
  functionName: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    query?: Record<string, string | undefined>;
    body?: unknown;
    formData?: FormData;
  } = {},
): Promise<EdgeResult<T>> {
  const baseUrl = getEdgeFunctionBaseUrl();
  if (!baseUrl) {
    return { data: null, error: "Conexão com servidor não configurada.", status: 0 };
  }

  const token = await getAccessToken();
  if (!token) {
    return { data: null, error: "Sua sessão expirou. Faça login novamente.", status: 401 };
  }

  const url = new URL(`${baseUrl}/${functionName}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== "") {
        url.searchParams.set(k, v);
      }
    }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  const anonKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  if (anonKey) {
    headers.apikey = anonKey;
  }

  let bodyPayload: BodyInit | undefined;
  if (options.formData) {
    bodyPayload = options.formData;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyPayload = JSON.stringify(options.body);
  }

  try {
    const resp = await fetch(url.toString(), {
      method: options.method ?? "GET",
      headers,
      body: bodyPayload,
    });

    const json = await resp.json().catch(() => ({ data: null, error: "Resposta inválida do servidor." }));
    return {
      data: (json?.data ?? null) as T | null,
      error: json?.error ?? (resp.ok ? null : `Erro HTTP ${resp.status}`),
      status: resp.status,
    };
  } catch {
    return {
      data: null,
      error: "Não foi possível conectar ao servidor. Verifique sua internet.",
      status: 0,
    };
  }
}
