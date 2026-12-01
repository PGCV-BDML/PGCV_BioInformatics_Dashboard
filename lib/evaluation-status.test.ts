import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadEvaluationStatus,
  loadEvaluationSubmitters,
} from "@/lib/evaluation-status";
import { ensureProgramEvaluation } from "@/lib/program-evaluation";
import { getCurrentUser, getRowsFromDB } from "@/lib/supabase";

vi.mock("@/lib/program-evaluation", () => ({
  ensureProgramEvaluation: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  getRowsFromDB: vi.fn(),
  getCurrentUser: vi.fn(),
}));

const responses = [
  // Submitted
  { assessment_id: "eval-1", participant_id: "ada", answers: { q: "Great" } },
  // Cleared by staff
  { assessment_id: "eval-1", participant_id: "bob", answers: {} },
  // Blank answers only
  { assessment_id: "eval-1", participant_id: "cy", answers: { q: "  " } },
  // Another program's evaluation
  { assessment_id: "eval-2", participant_id: "dee", answers: { q: 4 } },
  // A pre-test in this program
  { assessment_id: "pre-1", participant_id: "eve", answers: { q: 1 } },
];

describe("loadEvaluationSubmitters", () => {
  beforeEach(() => {
    vi.mocked(getRowsFromDB).mockImplementation(async (table) => {
      if (table === "assessment") {
        return [
          { id: "eval-1", program_id: "prog-1", type: "evaluation" },
          { id: "pre-1", program_id: "prog-1", type: "pre_test" },
          { id: "eval-2", program_id: "prog-2", type: "evaluation" },
        ] as never;
      }
      if (table === "assessment_response") return responses as never;
      return [] as never;
    });
  });

  it("lists learners with a filled-in evaluation for this program", async () => {
    await expect(loadEvaluationSubmitters("prog-1")).resolves.toEqual(
      new Set(["ada"]),
    );
  });

  it("is empty when the program has no evaluation yet", async () => {
    await expect(loadEvaluationSubmitters("prog-9")).resolves.toEqual(new Set());
  });
});

describe("loadEvaluationStatus", () => {
  beforeEach(() => {
    vi.mocked(ensureProgramEvaluation).mockResolvedValue({
      id: "eval-1",
      program_id: "prog-1",
      type: "evaluation",
      questions: [],
      is_open: true,
    });
    vi.mocked(getRowsFromDB).mockResolvedValue(responses as never);
  });

  it("reports a submitted evaluation", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "ada" } as never);
    await expect(loadEvaluationStatus("prog-1")).resolves.toMatchObject({
      submitted: true,
    });
  });

  it("does not count a cleared evaluation", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({ id: "bob" } as never);
    await expect(loadEvaluationStatus("prog-1")).resolves.toMatchObject({
      submitted: false,
    });
  });
});
