import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ProgramEvaluationForm from "./program-evaluation-form";
import { ensureProgramEvaluation } from "@/lib/program-evaluation";
import { loadProgramCertificates } from "@/lib/certificates";
import { getCurrentUser, getRowsFromDB, saveDataToDB } from "@/lib/supabase";
import type { Assessment } from "@/types/database";

vi.mock("./portal-context", () => ({
  usePortal: () => ({
    isStaff: false,
    isLearnerView: false,
    loading: false,
  }),
}));

const showToast = vi.fn();
vi.mock("./toast", () => ({
  useToast: () => ({ showToast }),
}));

vi.mock("@/lib/program-evaluation", () => ({
  ensureProgramEvaluation: vi.fn(),
}));

vi.mock("@/lib/certificates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/certificates")>()),
  loadProgramCertificates: vi.fn(),
}));

// Skip filling in every required question; the form's own validation is
// covered in lib/evaluation-form.test.ts.
vi.mock("@/lib/evaluation-form", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/evaluation-form")>()),
  missingRequiredAnswers: () => [],
}));

vi.mock("@/lib/supabase", () => ({
  getRowsFromDB: vi.fn(),
  getCurrentUser: vi.fn(),
  saveDataToDB: vi.fn(),
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null }) }),
      }),
    }),
  },
}));

function evaluation(isOpen: boolean): Assessment {
  return {
    id: "eval-1",
    program_id: "prog-1",
    type: "evaluation",
    questions: [],
    is_open: isOpen,
  };
}

function mockResponses(answers: Record<string, unknown> | null) {
  vi.mocked(getRowsFromDB).mockImplementation(async (table) => {
    if (table === "assessment_response" && answers) {
      return [
        {
          id: "resp-1",
          assessment_id: "eval-1",
          participant_id: "user-1",
          answers,
          score: null,
          submitted_at: "2026-10-10T01:00:00Z",
        },
      ] as never;
    }
    return [] as never;
  });
}

// Submit the form directly: the blank required inputs would otherwise stop
// jsdom's native validation from firing the submit.
async function submitEvaluation() {
  const button = await screen.findByRole("button", { name: "Submit Evaluation" });
  fireEvent.submit(button.closest("form")!);
}

describe("ProgramEvaluationForm (learner)", () => {
  beforeEach(() => {
    showToast.mockClear();
    vi.mocked(ensureProgramEvaluation).mockReset();
    vi.mocked(getRowsFromDB).mockReset();
    vi.mocked(saveDataToDB).mockReset();
    vi.mocked(loadProgramCertificates).mockReset().mockResolvedValue([]);
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "user-1",
      email: "ada@example.com",
      user_metadata: {},
    } as never);
    mockResponses(null);
  });

  it("shows a locked card while the evaluation is closed", async () => {
    vi.mocked(ensureProgramEvaluation).mockResolvedValue(evaluation(false));
    render(<ProgramEvaluationForm programId="prog-1" programType="training" />);

    expect(await screen.findByText("Evaluation Not Open Yet")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Submit Evaluation" }),
    ).not.toBeInTheDocument();
  });

  it("shows the thank-you card to a learner who already submitted", async () => {
    vi.mocked(ensureProgramEvaluation).mockResolvedValue(evaluation(true));
    mockResponses({ suggestions: "More hands-on exercises" });
    render(<ProgramEvaluationForm programId="prog-1" programType="training" />);

    expect(await screen.findByText("Evaluation Submitted")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Submit Evaluation" }),
    ).not.toBeInTheDocument();
  });

  it("links to the certificate once it has been uploaded", async () => {
    vi.mocked(ensureProgramEvaluation).mockResolvedValue(evaluation(true));
    mockResponses({ suggestions: "More hands-on exercises" });
    vi.mocked(loadProgramCertificates).mockResolvedValue([
      {
        id: "cert-1",
        program_id: "prog-1",
        participant_id: "user-1",
        issued_at: "2026-11-20T02:00:00Z",
        pdf_link: null,
        file_path: "prog-1/user-1/1-cert.pdf",
        file_name: "cert.pdf",
      },
    ]);
    render(<ProgramEvaluationForm programId="prog-1" programType="training" />);

    expect(
      await screen.findByRole("link", { name: /Get your certificate/ }),
    ).toHaveAttribute("href", "/dashboard/training/prog-1/certificate");
    expect(
      screen.getByText(/Your certificate is ready to download/),
    ).toBeInTheDocument();
  });

  it("lets a learner submit again after staff cleared their evaluation", async () => {
    vi.mocked(ensureProgramEvaluation).mockResolvedValue(evaluation(true));
    mockResponses({});
    render(<ProgramEvaluationForm programId="prog-1" programType="training" />);

    expect(
      await screen.findByRole("button", { name: "Submit Evaluation" }),
    ).toBeInTheDocument();
  });

  it("asks about the dashboard after the official form", async () => {
    vi.mocked(ensureProgramEvaluation).mockResolvedValue(evaluation(true));
    render(<ProgramEvaluationForm programId="prog-1" programType="training" />);

    expect(await screen.findByText("Dashboard experience")).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "20. Using the Dashboard" }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(
        /What can we do to improve the dashboard for future programs\?/,
      ),
    ).toBeInTheDocument();
  });

  it("submits the evaluation without creating a certificate", async () => {
    vi.mocked(ensureProgramEvaluation).mockResolvedValue(evaluation(true));
    vi.mocked(saveDataToDB).mockResolvedValue(undefined as never);
    render(<ProgramEvaluationForm programId="prog-1" programType="training" />);

    await submitEvaluation();

    expect(
      await screen.findByText(/will upload your certificate soon/),
    ).toBeInTheDocument();
    expect(saveDataToDB).toHaveBeenCalledTimes(1);
    expect(saveDataToDB).toHaveBeenCalledWith(
      "assessment_response",
      expect.any(String),
      expect.objectContaining({
        assessment_id: "eval-1",
        participant_id: "user-1",
      }),
    );
  });

  it("explains that the evaluation was closed when a submit is rejected", async () => {
    vi.mocked(ensureProgramEvaluation)
      .mockResolvedValueOnce(evaluation(true))
      .mockResolvedValueOnce(evaluation(false));
    vi.mocked(saveDataToDB).mockRejectedValue(
      new Error("new row violates row-level security policy"),
    );
    render(<ProgramEvaluationForm programId="prog-1" programType="training" />);

    await submitEvaluation();

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith(
        "The evaluation has been closed by the training team. Please contact them if you think this is a mistake.",
        "error",
      );
    });
    expect(screen.getByText("Evaluation Not Open Yet")).toBeInTheDocument();
  });
});
