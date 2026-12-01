import { describe, expect, it } from "vitest";
import {
  MAX_CERTIFICATE_BYTES,
  buildCertificatePath,
  certificateContentType,
  formatCertificateFileSize,
  validateCertificateFile,
} from "@/lib/certificate-file";

const PROGRAM = "11111111-1111-4111-8111-111111111111";
const PARTICIPANT = "22222222-2222-4222-8222-222222222222";

describe("validateCertificateFile", () => {
  it("accepts PDF, PNG, and JPEG files", () => {
    expect(
      validateCertificateFile(
        new File(["%PDF"], "Ada.pdf", { type: "application/pdf" }),
      ),
    ).toBeNull();
    expect(
      validateCertificateFile(new File(["x"], "Ada.png", { type: "image/png" })),
    ).toBeNull();
    expect(
      validateCertificateFile(
        new File(["x"], "Ada.JPEG", { type: "image/jpeg" }),
      ),
    ).toBeNull();
  });

  it("trusts the extension when the browser gives no type", () => {
    expect(validateCertificateFile(new File(["x"], "Ada.pdf"))).toBeNull();
  });

  it("rejects empty, oversized, and unsupported files", () => {
    expect(
      validateCertificateFile(
        new File([], "Ada.pdf", { type: "application/pdf" }),
      ),
    ).toMatch(/empty/);

    const big = new File(["x"], "Ada.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: MAX_CERTIFICATE_BYTES + 1 });
    expect(validateCertificateFile(big)).toMatch(/limit is 25\.0 MB/);

    expect(
      validateCertificateFile(
        new File(["x"], "Ada.docx", {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }),
      ),
    ).toMatch(/PDF, PNG, or JPEG/);
  });

  it("rejects a PDF name on a file of another type", () => {
    expect(
      validateCertificateFile(
        new File(["x"], "Ada.pdf", { type: "application/msword" }),
      ),
    ).toMatch(/PDF, PNG, or JPEG/);
  });
});

describe("buildCertificatePath", () => {
  it("nests the object under the program and participant", () => {
    expect(
      buildCertificatePath(PROGRAM, PARTICIPANT, "Ada Lovelace — Cert.PDF", 1700),
    ).toBe(`${PROGRAM}/${PARTICIPANT}/1700-ada-lovelace-cert.pdf`);
  });

  it("normalises .jpeg to .jpg", () => {
    expect(buildCertificatePath(PROGRAM, PARTICIPANT, "a.jpeg", 1)).toBe(
      `${PROGRAM}/${PARTICIPANT}/1-a.jpg`,
    );
  });

  it("refuses ids that aren't UUIDs", () => {
    expect(() => buildCertificatePath("../x", PARTICIPANT, "a.pdf")).toThrow();
    expect(() => buildCertificatePath(PROGRAM, "nope", "a.pdf")).toThrow();
  });
});

describe("certificate file helpers", () => {
  it("picks a content type from the type or the extension", () => {
    expect(
      certificateContentType(new File(["x"], "a.png", { type: "image/png" })),
    ).toBe("image/png");
    expect(certificateContentType(new File(["x"], "a.jpg"))).toBe("image/jpeg");
    expect(certificateContentType(new File(["x"], "a.pdf"))).toBe(
      "application/pdf",
    );
  });

  it("formats sizes", () => {
    expect(formatCertificateFileSize(512)).toBe("512 B");
    expect(formatCertificateFileSize(2048)).toBe("2 KB");
    expect(formatCertificateFileSize(3 * 1024 * 1024)).toBe("3.0 MB");
    expect(formatCertificateFileSize(null)).toBe("—");
  });
});
