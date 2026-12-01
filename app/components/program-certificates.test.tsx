import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ProgramCertificates, {
  buildParticipantCertificateRows,
} from "./program-certificates";
import {
  loadProgramCertificates,
  removeParticipantCertificate,
  resolveCertificateHref,
  saveParticipantCertificate,
} from "@/lib/certificates";
import {
  loadEvaluationStatus,
  loadEvaluationSubmitters,
} from "@/lib/evaluation-status";
import { getRowsFromDB, getUsersFromDB } from "@/lib/supabase";
import type { Certificate, ProgramEnrollment, User } from "@/types/database";

const portal = vi.hoisted(() => ({
  isStaff: true,
  isLearnerView: false,
  loading: false,
}));
vi.mock("./portal-context", () => ({ usePortal: () => portal }));

const showToast = vi.fn();
vi.mock("./toast", () => ({ useToast: () => ({ showToast }) }));

vi.mock("@/lib/supabase", () => ({
  getRowsFromDB: vi.fn(),
  getUsersFromDB: vi.fn(),
}));

vi.mock("@/lib/certificates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/certificates")>()),
  loadProgramCertificates: vi.fn(),
  saveParticipantCertificate: vi.fn(),
  removeParticipantCertificate: vi.fn(),
  resolveCertificateHref: vi.fn(),
}));

vi.mock("@/lib/evaluation-status", () => ({
  loadEvaluationStatus: vi.fn(),
  loadEvaluationSubmitters: vi.fn(),
}));

const ada = { id: "u-ada", name: "Ada Lovelace", email: "ada@example.com", role: "trainee" } as User;
const bob = { id: "u-bob", name: "Bob Builder", email: "bob@example.com", role: "trainee" } as User;

function enrollment(userId: string, status = "enrolled"): ProgramEnrollment {
  return {
    id: `enr-${userId}`,
    program_id: "prog-1",
    user_id: userId,
    status,
    enrolled_at: "2026-11-01T00:00:00Z",
    enrolled_by: null,
  } as ProgramEnrollment;
}

const adaCertificate: Certificate = {
  id: "cert-ada",
  program_id: "prog-1",
  participant_id: "u-ada",
  issued_at: "2026-11-20T02:00:00Z",
  pdf_link: null,
  file_path: "prog-1/u-ada/1-ada.pdf",
  file_name: "Ada Lovelace.pdf",
  file_size: 2048,
};

describe("buildParticipantCertificateRows", () => {
  it("lists enrolled learners and keeps certificates of people no longer listed", () => {
    const carol = { id: "u-carol", name: "Carol", email: "c@example.com" } as User;
    const rows = buildParticipantCertificateRows({
      programId: "prog-1",
      enrollments: [
        enrollment("u-ada"),
        enrollment("u-bob"),
        enrollment("u-carol", "withdrawn"),
      ],
      users: [ada, bob, carol],
      certificates: [
        adaCertificate,
        { ...adaCertificate, id: "cert-carol", participant_id: "u-carol" },
        { ...adaCertificate, id: "cert-other", program_id: "prog-2" },
      ],
      submitters: new Set(["u-ada"]),
    });

    expect(rows.map((r) => [r.id, r.available, r.evaluationSubmitted, r.notListed])).toEqual([
      ["u-ada", true, true, false],
      ["u-bob", false, false, false],
      ["u-carol", true, false, true],
    ]);
  });
});

describe("ProgramCertificates (staff)", () => {
  beforeEach(() => {
    portal.isStaff = true;
    portal.isLearnerView = false;
    showToast.mockClear();
    vi.mocked(getRowsFromDB).mockResolvedValue([
      enrollment("u-ada"),
      enrollment("u-bob"),
    ] as never);
    vi.mocked(getUsersFromDB).mockResolvedValue([ada, bob] as never);
    vi.mocked(loadProgramCertificates).mockResolvedValue([adaCertificate]);
    vi.mocked(loadEvaluationSubmitters).mockResolvedValue(new Set(["u-ada"]));
    vi.mocked(saveParticipantCertificate).mockReset();
    vi.mocked(removeParticipantCertificate).mockReset();
  });

  it("shows each participant's evaluation and certificate status", async () => {
    render(<ProgramCertificates programId="prog-1" programType="training" />);

    const adaRow = (await screen.findByText("Ada Lovelace")).closest("tr")!;
    expect(within(adaRow).getByText("Submitted")).toBeInTheDocument();
    expect(within(adaRow).getByText("Ada Lovelace.pdf")).toBeInTheDocument();
    expect(
      within(adaRow).getByRole("button", { name: "Replace Ada Lovelace's certificate" }),
    ).toBeInTheDocument();

    const bobRow = screen.getByText("Bob Builder").closest("tr")!;
    expect(within(bobRow).getByText("Not yet")).toBeInTheDocument();
    expect(within(bobRow).getByText("Not uploaded")).toBeInTheDocument();

    expect(screen.getByText("1 of 2 uploaded")).toBeInTheDocument();
  });

  it("uploads a participant's certificate", async () => {
    vi.mocked(saveParticipantCertificate).mockResolvedValue({
      ...adaCertificate,
      id: "cert-bob",
      participant_id: "u-bob",
      file_name: "Bob.pdf",
    });
    render(<ProgramCertificates programId="prog-1" programType="training" />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Upload Bob Builder's certificate" }),
    );
    const file = new File(["%PDF"], "Bob.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("certificate-file-input"), {
      target: { files: [file] },
    });

    expect(await screen.findByText("Bob.pdf")).toBeInTheDocument();
    expect(saveParticipantCertificate).toHaveBeenCalledWith({
      programId: "prog-1",
      participantId: "u-bob",
      file,
    });
    expect(showToast).toHaveBeenCalledWith(
      expect.stringMatching(/once they submit the evaluation/),
      "success",
    );
    expect(screen.getByText("2 of 2 uploaded")).toBeInTheDocument();
  });

  it("rejects an unsupported file before uploading", async () => {
    render(<ProgramCertificates programId="prog-1" programType="training" />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Upload Bob Builder's certificate" }),
    );
    fireEvent.change(screen.getByTestId("certificate-file-input"), {
      target: {
        files: [new File(["x"], "Bob.docx", { type: "application/msword" })],
      },
    });

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        expect.stringMatching(/PDF, PNG, or JPEG/),
        "error",
      ),
    );
    expect(saveParticipantCertificate).not.toHaveBeenCalled();
  });

  it("removes a certificate after confirming", async () => {
    vi.mocked(removeParticipantCertificate).mockResolvedValue();
    render(<ProgramCertificates programId="prog-1" programType="training" />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Remove Ada Lovelace's certificate" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(removeParticipantCertificate).toHaveBeenCalledWith(adaCertificate),
    );
    const adaRow = screen.getByText("Ada Lovelace").closest("tr")!;
    expect(await within(adaRow).findByText("Not uploaded")).toBeInTheDocument();
  });
});

describe("ProgramCertificates (learner)", () => {
  beforeEach(() => {
    portal.isStaff = false;
    portal.isLearnerView = true;
    vi.mocked(loadProgramCertificates).mockReset();
    vi.mocked(resolveCertificateHref).mockReset();
  });

  function status(submitted: boolean, isOpen = true) {
    vi.mocked(loadEvaluationStatus).mockResolvedValue({
      evaluation: {
        id: "eval-1",
        program_id: "prog-1",
        type: "evaluation",
        questions: [],
        is_open: isOpen,
      },
      submitted,
      user: { id: "u-ada" } as never,
    });
  }

  it("asks for the evaluation first", async () => {
    status(false);
    render(<ProgramCertificates programId="prog-1" programType="training" />);

    expect(await screen.findByText("Submit the Evaluation First")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Go to the evaluation/ })).toHaveAttribute(
      "href",
      "/dashboard/training/prog-1/evaluation",
    );
    expect(loadProgramCertificates).not.toHaveBeenCalled();
  });

  it("says when the evaluation isn't open yet", async () => {
    status(false, false);
    render(<ProgramCertificates programId="prog-1" programType="internship" />);

    expect(
      await screen.findByText(/internship team will open it at the end/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Go to the evaluation/ })).toBeNull();
  });

  it("waits for staff to upload the certificate", async () => {
    status(true);
    vi.mocked(loadProgramCertificates).mockResolvedValue([]);
    render(<ProgramCertificates programId="prog-1" programType="training" />);

    expect(await screen.findByText("Certificate Not Ready Yet")).toBeInTheDocument();
  });

  it("offers the uploaded certificate", async () => {
    status(true);
    vi.mocked(loadProgramCertificates).mockResolvedValue([adaCertificate]);
    vi.mocked(resolveCertificateHref).mockResolvedValue("https://signed/preview");
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<ProgramCertificates programId="prog-1" programType="training" />);

    expect(await screen.findByText("Your Certificate Is Ready")).toBeInTheDocument();
    expect(screen.getByText("Ada Lovelace.pdf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Preview/ }));
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        "https://signed/preview",
        "_blank",
        "noopener,noreferrer",
      ),
    );
    expect(resolveCertificateHref).toHaveBeenCalledWith(adaCertificate, {
      download: false,
    });
    open.mockRestore();
  });
});
