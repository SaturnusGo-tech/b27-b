import type { AnalysisSessionStatus } from "../analysis-session-status/analysis-session-status";
import type { AnalysisStage } from "../analysis-stage/analysis-stage";

export type IdempotencyReservationRow = Readonly<{
  session_id: string;
}>;

export type ActiveScopeReservationRow = Readonly<{
  scope_fingerprint: string;
  session_id: string;
  scope_id: string;
  source_issue_key: string;
  created_at: string;
}>;

export type ScopeCollisionRow = Readonly<{
  session_id: string;
  status: AnalysisSessionStatus;
  stage: AnalysisStage;
  created_at: string;
  completed_at: string | null;
}>;

export type ScopeRunCountRow = Readonly<{
  source_issue_key: string;
  runs_count: number | string;
}>;
