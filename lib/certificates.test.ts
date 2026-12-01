import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  isCertificateAvailable,
  legacyCertificateLink,
  removeParticipantCertificate,
  resolveCertificateHref,
  saveParticipantCertificate,
} from "@/lib/certificates";
import {
  deleteCertificateFile,
  getCertificateSignedUrl,
  uploadCertificateFile,
} from "@/lib/certificate-file";

vi.mock("@/lib/certificate-file", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/certificate-file")>()),
  uploadCertificateFile: vi.fn(),
  deleteCertificateFile: vi.fn(),
  getCertificateSignedUrl: vi.fn(),
}));

// A tiny stand-in for the query builder: each chain resolves to the
// next queued result for that terminal call.
const db = vi.hoisted(() => ({
  current: { data: null as unknown, error: null as unknown },
  saved: { data: null as unknown, error: null as unknown },
  deleted: { error: null as unknown },
  upserts: [] as unknown[],
}));

vi.mock("@/lib/supabase", () => {
  const from = () => ({
    select: () => {
      const chain = {
        eq: () => chain,
        maybeSingle: async () => db.current,
      };
      return chain;
    },
    upsert: (row: unknown) => {
      db.upserts.push(row);
      return {
        select: () => ({ single: async () => db.saved }),
      };
    },
    delete: () => ({ eq: async () => db.deleted }),
  });
  return { supabase: { from } };
});

const file = new File(["%PDF"], "Ada.pdf", { type: "application/pdf" });
const meta = {
  file_path: "prog/ada/2-ada.pdf",
  file_name: "Ada.pdf",
  file_size: 4,
};

describe("saveParticipantCertificate", () => {
  beforeEach(() => {
    vi.mocked(uploadCertificateFile).mockReset().mockResolvedValue(meta);
    vi.mocked(deleteCertificateFile).mockReset().mockResolvedValue();
    db.current = { data: null, error: null };
    db.saved = { data: { id: "cert-1", ...meta }, error: null };
    db.upserts = [];
  });

  it("uploads, then upserts the row by program and participant", async () => {
    const saved = await saveParticipantCertificate({
      programId: "prog",
      participantId: "ada",
      file,
    });

    expect(saved).toMatchObject({ id: "cert-1", file_path: meta.file_path });
    expect(db.upserts).toEqual([
      { program_id: "prog", participant_id: "ada", ...meta },
    ]);
    expect(deleteCertificateFile).not.toHaveBeenCalled();
  });

  it("removes the replaced file once the row points at the new one", async () => {
    db.current = {
      data: { id: "cert-1", file_path: "prog/ada/1-old.pdf" },
      error: null,
    };

    await saveParticipantCertificate({
      programId: "prog",
      participantId: "ada",
      file,
    });

    expect(deleteCertificateFile).toHaveBeenCalledTimes(1);
    expect(deleteCertificateFile).toHaveBeenCalledWith("prog/ada/1-old.pdf");
  });

  it("removes the new file and keeps the old one when the row write fails", async () => {
    db.current = {
      data: { id: "cert-1", file_path: "prog/ada/1-old.pdf" },
      error: null,
    };
    db.saved = { data: null, error: { message: "denied" } };

    await expect(
      saveParticipantCertificate({ programId: "prog", participantId: "ada", file }),
    ).rejects.toThrow(/Couldn't save the certificate/);

    expect(deleteCertificateFile).toHaveBeenCalledTimes(1);
    expect(deleteCertificateFile).toHaveBeenCalledWith(meta.file_path);
  });

  it("still succeeds if the old file can't be removed", async () => {
    db.current = {
      data: { id: "cert-1", file_path: "prog/ada/1-old.pdf" },
      error: null,
    };
    vi.mocked(deleteCertificateFile).mockRejectedValue(new Error("nope"));

    await expect(
      saveParticipantCertificate({ programId: "prog", participantId: "ada", file }),
    ).resolves.toMatchObject({ id: "cert-1" });
  });

  it("does not upload when the current row can't be read", async () => {
    db.current = { data: null, error: { message: "offline" } };

    await expect(
      saveParticipantCertificate({ programId: "prog", participantId: "ada", file }),
    ).rejects.toThrow(/Couldn't save the certificate/);
    expect(uploadCertificateFile).not.toHaveBeenCalled();
  });
});

describe("removeParticipantCertificate", () => {
  beforeEach(() => {
    vi.mocked(deleteCertificateFile).mockReset().mockResolvedValue();
    db.deleted = { error: null };
  });

  it("deletes the row, then the file", async () => {
    await removeParticipantCertificate({ id: "cert-1", file_path: meta.file_path });
    expect(deleteCertificateFile).toHaveBeenCalledWith(meta.file_path);
  });

  it("keeps the file when the row can't be deleted", async () => {
    db.deleted = { error: { message: "denied" } };
    await expect(
      removeParticipantCertificate({ id: "cert-1", file_path: meta.file_path }),
    ).rejects.toThrow(/Couldn't remove the certificate/);
    expect(deleteCertificateFile).not.toHaveBeenCalled();
  });
});

describe("certificate availability", () => {
  it("accepts an uploaded file or an http(s) legacy link", () => {
    expect(isCertificateAvailable({ file_path: "a/b/c.pdf", pdf_link: null })).toBe(
      true,
    );
    expect(
      isCertificateAvailable({
        file_path: null,
        pdf_link: "https://drive.example/cert.pdf",
      }),
    ).toBe(true);
    expect(
      isCertificateAvailable({ file_path: null, pdf_link: "/certificates/x.pdf" }),
    ).toBe(false);
    expect(isCertificateAvailable({ file_path: "  ", pdf_link: null })).toBe(false);
    expect(isCertificateAvailable(null)).toBe(false);
  });

  it("only treats http(s) links as legacy links", () => {
    expect(legacyCertificateLink({ pdf_link: "javascript:alert(1)" })).toBeNull();
    expect(legacyCertificateLink({ pdf_link: " https://x.example/c " })).toBe(
      "https://x.example/c",
    );
  });

  it("signs uploaded files and falls back to the legacy link", async () => {
    vi.mocked(getCertificateSignedUrl).mockResolvedValue("https://signed");
    await expect(
      resolveCertificateHref(
        { file_path: "a/b/c.pdf", file_name: "Ada.pdf", pdf_link: null },
        { download: true },
      ),
    ).resolves.toBe("https://signed");
    expect(getCertificateSignedUrl).toHaveBeenCalledWith("a/b/c.pdf", {
      fileName: "Ada.pdf",
      download: true,
    });

    await expect(
      resolveCertificateHref({
        file_path: null,
        file_name: null,
        pdf_link: "https://x.example/c",
      }),
    ).resolves.toBe("https://x.example/c");
  });
});
