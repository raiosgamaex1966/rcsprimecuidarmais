import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const SUPABASE_PUBLISHABLE_KEY = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim();

export function isSupabaseConfigured(): boolean {
  return (
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("SEU_PROJECT_ID") &&
    SUPABASE_PUBLISHABLE_KEY.length > 20 &&
    !SUPABASE_PUBLISHABLE_KEY.includes("SUA_PUBLISHABLE_KEY")
  );
}

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the Supabase Auth client strictly for authentication & invoking Edge Functions.
 * Never call supabase.from() for business logic or sensitive queries from the browser.
 */
export function getSupabaseAuthClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

export function getEdgeFunctionBaseUrl(): string {
  if (!SUPABASE_URL) return "";
  return `${SUPABASE_URL.replace(/\/+$/, "")}/functions/v1`;
}
