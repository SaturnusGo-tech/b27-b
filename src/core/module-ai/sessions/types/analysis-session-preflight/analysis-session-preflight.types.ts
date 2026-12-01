import type { AiProviderReadinessSnapshot } from "../../../diagnostics/types/ai-provider-readiness.types";
import type { AnalysisSessionStatus } from "../analysis-session-status/analysis-session-status";
import type { AnalysisStage } from "../analysis-stage/analysis-stage";

export type AnalysisSessionScopeCollisionType =
  | "exact_active_duplicate"
  | "exact_completed_duplicate"
  | "same_root_active_overlap"
  | "same_root_completed_overlap";

export type AnalysisSessionPreflightStatus = "ready" | "warning" | "blocked";

export type AnalysisSessionScopeCollision = Readonly<{
  type: AnalysisSessionScopeCollisionType;
  existingSessionId: string;
  existingStatus: AnalysisSessionStatus;
  existingStage: AnalysisStage;
  existingCreatedAt: string;
  existingCompletedAt: string | null;
}>;

export type AnalysisSessionPreflightScope = Readonly<{
  scopeId: string;
  trackerKey: string;
  trackerReference: string;
  includeChildTasks: boolean;
  fingerprint: string;
  previousRunsCount: number;
  suggestedVersion: number;
  suggestedDisplayName: string;
  collisions: readonly AnalysisSessionScopeCollision[];
}>;

export type AnalysisSessionPreflightResult = Readonly<{
  status: AnalysisSessionPreflightStatus;
  suggestedVersion: number;
  suggestedDisplayName: string;
  scopes: readonly AnalysisSessionPreflightScope[];
  blockedScopeIds: readonly string[];
  allowedScopeIds: readonly string[];
  aiProviderReadiness: AiProviderReadinessSnapshot;
}>;
