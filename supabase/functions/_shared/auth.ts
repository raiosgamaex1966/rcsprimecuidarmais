// JWT verification and multi-tenant context resolution for CuidarMais Edge Functions
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export interface AuthContext {
  userId: string;
  email: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  role: "owner" | "caregiver_family" | "caregiver_private" | "elder";
  memberName: string;
  admin: SupabaseClient;
}

export function createAdminClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    throw new Error("Configuração de servidor Supabase ausente.");
  }
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function verifyUserFromJwt(req: Request): Promise<{
  userId: string;
  email: string;
  fullName: string;
  admin: SupabaseClient;
} | null> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) {
    return null;
  }

  return {
    userId: data.user.id,
    email: data.user.email ?? "",
    fullName: String(data.user.user_metadata?.full_name ?? data.user.email?.split("@")[0] ?? "Cuidador"),
    admin,
  };
}

/**
 * Resolves authenticated user AND their authoritative tenant_id from cm_tenant_members.
 * Never reads tenant_id from client request body or query params.
 */
export async function requireTenantAuth(req: Request): Promise<AuthContext | null> {
  const user = await verifyUserFromJwt(req);
  if (!user) return null;

  const { data: membership, error } = await user.admin
    .from("cm_tenant_members")
    .select("tenant_id, role, full_name, cm_tenants(id, name, slug)")
    .eq("user_id", user.userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !membership?.tenant_id) {
    return null;
  }

  const tenantData = Array.isArray(membership.cm_tenants)
    ? membership.cm_tenants[0]
    : (membership.cm_tenants as { id: string; name: string; slug: string } | null);

  return {
    userId: user.userId,
    email: user.email,
    tenantId: membership.tenant_id,
    tenantSlug: tenantData?.slug ?? "",
    tenantName: tenantData?.name ?? "Workspace CuidarMais",
    role: membership.role as AuthContext["role"],
    memberName: membership.full_name || user.fullName,
    admin: user.admin,
  };
}
