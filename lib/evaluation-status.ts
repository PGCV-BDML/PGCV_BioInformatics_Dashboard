import { hasEvaluationAnswers } from "@/lib/evaluation-summary";
import { ensureProgramEvaluation } from "@/lib/program-evaluation";
import { getCurrentUser, getRowsFromDB } from "@/lib/supabase";
import type { Assessment, AssessmentResponse } from "@/types/database";

export type EvaluationStatus = {
  evaluation: Assessment | null;
  submitted: boolean;
  user: Awaited<ReturnType<typeof getCurrentUser>>;
};

/**
 * Whether the program's evaluation exists, and whether the signed-in learner
 * has already submitted it. A cleared evaluation (answers wiped) doesn't
 * count. Same rule as has_submitted_program_evaluation() in the database,
 * which gates certificate downloads.
 */
export async function loadEvaluationStatus(
  programId: string,
): Promise<EvaluationStatus> {
  const [evaluation, responses, user] = await Promise.all([
    ensureProgramEvaluation(programId),
    getRowsFromDB<AssessmentResponse>("assessment_response"),
    getCurrentUser(),
  ]);
  const submitted = Boolean(
    evaluation &&
      user &&
      responses.some(
        (row) =>
          row.assessment_id === evaluation.id &&
          row.participant_id === user.id &&
          hasEvaluationAnswers(row.answers),
      ),
  );
  return { evaluation, submitted, user };
}

/**
 * Participant ids that have submitted the program's evaluation. For staff
 * views; does not create the evaluation if the program has none yet.
 */
export async function loadEvaluationSubmitters(
  programId: string,
): Promise<Set<string>> {
  const [assessments, responses] = await Promise.all([
    getRowsFromDB<Assessment>("assessment"),
    getRowsFromDB<AssessmentResponse>("assessment_response"),
  ]);
  const evaluationIds = new Set(
    assessments
      .filter((a) => a.program_id === programId && a.type === "evaluation")
      .map((a) => a.id),
  );
  return new Set(
    responses
      .filter(
        (row) =>
          evaluationIds.has(row.assessment_id) &&
          hasEvaluationAnswers(row.answers),
      )
      .map((row) => row.participant_id),
  );
}
