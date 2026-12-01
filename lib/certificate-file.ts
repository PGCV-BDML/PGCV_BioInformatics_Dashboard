import { supabase } from "@/lib/supabase";

/** Private bucket created in 20261201120000_certificate_uploads.sql. */
export const CERTIFICATES_BUCKET = "certificates";

/** Mirrors the bucket's own file_size_limit so the UI can fail fast. */
export const MAX_CERTIFICATE_BYTES = 25 * 1024 * 1024;

const SIGNED_URL_TTL_SECONDS = 60 * 10;

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
]);

const EXTENSION_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

/** Value for a file input's `accept` attribute. */
export const CERTIFICATE_ACCEPT =
  "application/pdf,image/png,image/jpeg,.pdf,.png,.jpg,.jpeg";

export type CertificateFileMeta = {
  file_path: string;
  file_name: string;
  file_size: number;
};

export function formatCertificateFileSize(
  bytes: number | null | undefined,
): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function hasUploadedCertificate(
  path: string | null | undefined,
): boolean {
  return Boolean(path?.trim());
}

function fileExtension(name: string): string {
  const match = /\.[^.]+$/.exec(name.trim().toLowerCase());
  return match?.[0] ?? "";
}

function slugifyFileBase(name: string): string {
  const withoutExt = name.replace(/\.[^.]+$/, "");
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "certificate";
}

/** The content type to store, preferring the browser's, else the extension's. */
export function certificateContentType(file: File): string {
  if (ALLOWED_MIME_TYPES.has(file.type)) return file.type;
  return EXTENSION_MIME[fileExtension(file.name)] ?? "application/octet-stream";
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `{program_id}/{participant_id}/{unix_ms}-{slug}.ext`. Uploads never
 * overwrite: a replacement gets a new key, and the old object is removed once
 * the row points at the new one.
 */
export function buildCertificatePath(
  programId: string,
  participantId: string,
  fileName: string,
  now: number = Date.now(),
): string {
  if (!UUID_PATTERN.test(programId) || !UUID_PATTERN.test(participantId)) {
    throw new Error("Couldn't upload the certificate. Please try again.");
  }
  const ext = fileExtension(fileName);
  const safeExt = !(ext in EXTENSION_MIME) ? ".pdf" : ext === ".jpeg" ? ".jpg" : ext;
  return `${programId}/${participantId}/${now}-${slugifyFileBase(fileName)}${safeExt}`;
}

export function validateCertificateFile(file: File): string | null {
  if (file.size <= 0) {
    return "That file looks empty. Please choose another certificate.";
  }
  if (file.size > MAX_CERTIFICATE_BYTES) {
    return `That file is ${formatCertificateFileSize(file.size)}. The limit is ${formatCertificateFileSize(MAX_CERTIFICATE_BYTES)}.`;
  }

  const ext = fileExtension(file.name);
  const extOk = ext in EXTENSION_MIME;
  const mimeOk = ALLOWED_MIME_TYPES.has(file.type);
  // Trust the extension when the browser gives no type, but reject a
  // mismatch such as a .pdf name on a Word file.
  if (!extOk || (file.type && !mimeOk)) {
    return "Upload the certificate as a PDF, PNG, or JPEG file.";
  }

  return null;
}

export async function uploadCertificateFile(options: {
  programId: string;
  participantId: string;
  file: File;
}): Promise<CertificateFileMeta> {
  const { programId, participantId, file } = options;

  const validationError = validateCertificateFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const path = buildCertificatePath(programId, participantId, file.name);
  const { error } = await supabase.storage
    .from(CERTIFICATES_BUCKET)
    .upload(path, file, {
      contentType: certificateContentType(file),
      upsert: false,
    });

  if (error) {
    console.error("Failed to upload certificate:", error);
    throw new Error("Couldn't upload the certificate. Please try again.");
  }

  return {
    file_path: path,
    file_name: file.name,
    file_size: file.size,
  };
}

/**
 * A short-lived link to the stored file. With `download`, the browser saves it
 * under the original file name; without, it opens inline (preview).
 */
export async function getCertificateSignedUrl(
  path: string | null | undefined,
  options: { fileName?: string | null; download?: boolean } = {},
): Promise<string | null> {
  const key = path?.trim();
  if (!key) return null;

  const downloadName =
    options.fileName?.trim() || key.split("/").pop() || "certificate";

  const { data, error } = await supabase.storage
    .from(CERTIFICATES_BUCKET)
    .createSignedUrl(
      key,
      SIGNED_URL_TTL_SECONDS,
      options.download ? { download: downloadName } : undefined,
    );

  if (error) {
    console.error("Failed to sign certificate URL:", error);
    return null;
  }

  return data?.signedUrl ?? null;
}

export async function deleteCertificateFile(
  path: string | null | undefined,
): Promise<void> {
  const key = path?.trim();
  if (!key) return;

  const { error } = await supabase.storage
    .from(CERTIFICATES_BUCKET)
    .remove([key]);

  if (error) {
    console.error("Failed to delete certificate file:", error);
    throw new Error("Couldn't remove the certificate file. Please try again.");
  }
}
