import type { AnalysisExecutionJobFailure } from "../model/analysis-job.types";

export type AnalysisRetryDecision =
  | Readonly<{
      action: "retry";
      failure: AnalysisExecutionJobFailure;
      runAfter: string;
      delayMs: number;
    }>
  | Readonly<{
      action: "defer";
      failure: AnalysisExecutionJobFailure;
      runAfter: string;
      delayMs: number;
      attemptsPreserved: true;
    }>
  | Readonly<{
      action: "fail";
      failure: AnalysisExecutionJobFailure;
    }>;
