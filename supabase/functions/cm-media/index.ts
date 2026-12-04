// Edge Function: cm-media
// Secure upload, signed URL generation, and deletion for Supabase Storage Bucket `cm-media`
// Confines all object paths strictly inside `${tenantId}/${folder}/...`.
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";

const BUCKET_NAME = "cm-media";
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const ALLOWED_FOLDERS = new Set(["prescriptions", "medications", "avatars"]);

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireTenantAuth(req);
  if (!auth) {
    return jsonResponse(req, { data: null, error: "Autenticação obrigatória." }, 401);
  }

  try {
    // POST: Upload file via multipart/form-data
    if (req.method === "POST") {
      const formData = await req.formData();
      const file = formData.get("file");
      const rawFolder = String(formData.get("folder") ?? "prescriptions").toLowerCase();
      const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : "prescriptions";

      if (!(file instanceof File)) {
        return jsonResponse(req, { data: null, error: "Arquivo não enviado." }, 400);
      }

      const ext = ALLOWED_MIME[file.type];
      if (!ext) {
        return jsonResponse(
          req,
          { data: null, error: "Formato não permitido. Envie JPG, PNG, WebP ou PDF." },
          400,
        );
      }

      if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
        return jsonResponse(
          req,
          { data: null, error: "Tamanho inválido. O arquivo deve ter no máximo 10 MB." },
          400,
        );
      }

      const objectPath = `${auth.tenantId}/${folder}/${crypto.randomUUID()}.${ext}`;
      const arrayBuffer = await file.arrayBuffer();

      const { error: uploadErr } = await auth.admin.storage
        .from(BUCKET_NAME)
        .upload(objectPath, arrayBuffer, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadErr) {
        return jsonResponse(req, { data: null, error: "Não foi possível salvar a mídia no storage." }, 500);
      }

      const { data: signed } = await auth.admin.storage
        .from(BUCKET_NAME)
        .createSignedUrl(objectPath, 60 * 60 * 24 * 7);

      return jsonResponse(
        req,
        {
          data: {
            path: objectPath,
            url: signed?.signedUrl ?? null,
            mime: file.type,
            size: file.size,
          },
          error: null,
        },
        201,
      );
    }

    // GET: Refresh signed URL for an existing tenant-owned file path
    if (req.method === "GET") {
      const url = new URL(req.url);
      const path = String(url.searchParams.get("path") ?? "");
      if (!path || !path.startsWith(`${auth.tenantId}/`) || path.includes("..")) {
        return jsonResponse(req, { data: null, error: "Acesso negado ao arquivo solicitado." }, 403);
      }

      const { data: signed, error } = await auth.admin.storage
        .from(BUCKET_NAME)
        .createSignedUrl(path, 60 * 60);

      if (error || !signed?.signedUrl) {
        return jsonResponse(req, { data: null, error: "Arquivo não encontrado." }, 404);
      }

      return jsonResponse(req, { data: { url: signed.signedUrl }, error: null });
    }

    // DELETE: Remove a tenant-owned file
    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const path = String(url.searchParams.get("path") ?? "");
      if (!path || !path.startsWith(`${auth.tenantId}/`) || path.includes("..")) {
        return jsonResponse(req, { data: null, error: "Acesso negado para exclusão." }, 403);
      }

      await auth.admin.storage.from(BUCKET_NAME).remove([path]);
      return jsonResponse(req, { data: { deleted: true }, error: null });
    }

    return jsonResponse(req, { data: null, error: "Método não suportado." }, 405);
  } catch {
    return jsonResponse(req, { data: null, error: "Erro interno no serviço de mídias." }, 500);
  }
});
