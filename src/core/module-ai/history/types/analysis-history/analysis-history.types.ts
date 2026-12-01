import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type { AnalysisSessionStatus } from "../../../sessions/types/analysis-session-status/analysis-session-status";
import type { AnalysisAgentRunMetadata } from "../../../agent/types/analysis-agent-metadata/analysis-agent-metadata.types";

export type AnalysisHistoryCursor = Readonly<{
  historyNumber: number;
}>;

export type AnalysisHistoryExecutor = Readonly<{
  userId: string;
  displayName: string | null;
  avatarUrl: string | null;
}>;

export type AnalysisHistoryItem = Readonly<{
  sessionId: string;
  historyKey: string;
  mode: AnalysisMode;
  status: AnalysisSessionStatus;
  taskTitle: string;
  displayName: string;
  executor: AnalysisHistoryExecutor;
  agentMode: AnalysisAgentRunMetadata;
  hasRequirementsReview: boolean;
  hasTestCases: boolean;
  tmsTestPlanUrl: string | null;
  startedAt: string;
  completedAt: string | null;
}>;

export type AnalysisHistoryPage = Readonly<{
  items: readonly AnalysisHistoryItem[];
  nextCursor: string | null;
}>;
