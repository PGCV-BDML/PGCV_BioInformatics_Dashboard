import {
  deleteCertificateFile,
  getCertificateSignedUrl,
  hasUploadedCertificate,
  uploadCertificateFile,
} from "@/lib/certificate-file";
import { supabase } from "@/lib/supabase";
import type { Certificate } from "@/types/database";

/** Certificate rows for one program that the caller may read (RLS-filtered). */
export async function loadProgramCertificates(
  programId: string,
): Promise<Certificate[]> {
  const { data, error } = await supabase
    .from("certificate")
    .select("*")
    .eq("program_id", programId);
  if (error) {
    console.error("Failed to load certificates:", error);
    throw error;
  }
  return (data ?? []) as Certificate[];
}

/**
 * Upload a participant's certificate, creating or replacing their row.
 *
 * The new file goes up under a fresh key first, then the row is pointed at
 * it. If the row write fails, the new file is removed so nothing is left
 * orphaned. The previous file is removed only once the row has moved on.
 */
export async function saveParticipantCertificate(options: {
  programId: string;
  participantId: string;
  file: File;
}): Promise<Certificate> {
  const { programId, participantId, file } = options;

  const { data: current, error: currentError } = await supabase
    .from("certificate")
    .select("id, file_path")
    .eq("program_id", programId)
    .eq("participant_id", participantId)
    .maybeSingle();
  if (currentError) {
    console.error("Failed to look up the current certificate:", currentError);
    throw new Error("Couldn't save the certificate. Please try again.");
  }

  const meta = await uploadCertificateFile({ programId, participantId, file });

  const { data: saved, error: saveError } = await supabase
    .from("certificate")
    .upsert(
      {
        program_id: programId,
        participant_id: participantId,
        ...meta,
      },
      { onConflict: "program_id,participant_id" },
    )
    .select()
    .single();

  if (saveError || !saved) {
    console.error("Failed to save certificate row:", saveError);
    try {
      await deleteCertificateFile(meta.file_path);
    } catch {
      // Already logged; the row never pointed at this file.
    }
    throw new Error("Couldn't save the certificate. Please try again.");
  }

  const previousPath = (current as { file_path?: string | null } | null)
    ?.file_path;
  if (hasUploadedCertificate(previousPath) && previousPath !== meta.file_path) {
    try {
      await deleteCertificateFile(previousPath);
    } catch {
      // The row already points at the new file; a stale object is harmless.
    }
  }

  return saved as Certificate;
}

/**
 * Remove a participant's certificate. The row goes first so the learner loses
 * access straight away; the file follows.
 */
export async function removeParticipantCertificate(
  certificate: Pick<Certificate, "id" | "file_path">,
): Promise<void> {
  const { error } = await supabase
    .from("certificate")
    .delete()
    .eq("id", certificate.id);
  if (error) {
    console.error("Failed to delete certificate row:", error);
    throw new Error("Couldn't remove the certificate. Please try again.");
  }

  try {
    await deleteCertificateFile(certificate.file_path);
  } catch {
    // The row is gone, so nobody can reach the file any more.
  }
}

/** Legacy rows may carry an external link instead of an uploaded file. */
export function legacyCertificateLink(
  certificate: Pick<Certificate, "pdf_link">,
): string | null {
  const link = certificate.pdf_link?.trim();
  if (!link) return null;
  try {
    const url = new URL(link);
    return url.protocol === "http:" || url.protocol === "https:" ? link : null;
  } catch {
    return null;
  }
}

/** Whether a row has something a participant can open. */
export function isCertificateAvailable(
  certificate: Pick<Certificate, "file_path" | "pdf_link"> | null | undefined,
): boolean {
  if (!certificate) return false;
  return (
    hasUploadedCertificate(certificate.file_path) ||
    legacyCertificateLink(certificate) !== null
  );
}

/** A link that opens (or downloads) the certificate, or null if none. */
export async function resolveCertificateHref(
  certificate: Pick<Certificate, "file_path" | "file_name" | "pdf_link">,
  options: { download?: boolean } = {},
): Promise<string | null> {
  if (hasUploadedCertificate(certificate.file_path)) {
    return getCertificateSignedUrl(certificate.file_path, {
      fileName: certificate.file_name,
      download: options.download,
    });
  }
  return legacyCertificateLink(certificate);
}
