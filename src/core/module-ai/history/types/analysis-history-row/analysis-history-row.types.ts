import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type { AnalysisSessionStatus } from "../../../sessions/types/analysis-session-status/analysis-session-status";

export type AnalysisHistoryRow = Readonly<{
  history_number: number;
  session_id: string;
  user_id: string;
  mode: AnalysisMode;
  status: AnalysisSessionStatus;
  request_json: string;
  result_json: string | null;
  created_at: string;
  completed_at: string | null;
}>;
