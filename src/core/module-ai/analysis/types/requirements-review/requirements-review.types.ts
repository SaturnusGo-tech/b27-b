import type { AiOutboundAnonymizationAuditRecord } from "../ai-prompt-anonymization/ai-prompt-anonymization.types";
import type {
  AiArtifactSourceLedger,
  AiChunkManifestEntry,
  AiCoverageMapEntry,
} from "../ai-orchestration/ai-orchestration.types";
import type {
  RequirementsEvidenceClaim,
  RequirementsEvidenceReference,
} from "../requirements-evidence/requirements-evidence.types";
import type { ReviewAnalyticsFocus } from "../review-analytics-focus/review-analytics-focus.types";

export type ReviewSeverity = "low" | "medium" | "high" | "critical";

export type RequirementsReviewFindingSection =
  | "risks"
  | "ambiguities"
  | "contradictions"
  | "gaps"
  | "dependencies"
  | "nonTestableAreas"
  | "criticalChecks";

export type RequirementsFindingDraft = Readonly<{
  title: string;
  description: string;
  impact: string;
  action: string;
  severity: ReviewSeverity;
  evidence: readonly RequirementsEvidenceClaim[];
}>;

export type RequirementsQuestionDraft = Readonly<{
  question: string;
  rationale: string;
  evidence: readonly RequirementsEvidenceClaim[];
}>;

export type RequirementsReviewChunkFindingDraft = Readonly<{
  title?: string;
  issue: string;
  impact: string;
  action: string;
  severity: ReviewSeverity;
  evidence: readonly RequirementsEvidenceClaim[];
}>;

export type RequirementsReviewChunkDraftArtifact = Readonly<{
  risks: readonly RequirementsReviewChunkFindingDraft[];
  ambiguities: readonly RequirementsReviewChunkFindingDraft[];
  contradictions: readonly RequirementsReviewChunkFindingDraft[];
  gaps: readonly RequirementsReviewChunkFindingDraft[];
  dependencies: readonly RequirementsReviewChunkFindingDraft[];
  nonTestableAreas: readonly RequirementsReviewChunkFindingDraft[];
  criticalChecks: readonly RequirementsReviewChunkFindingDraft[];
  questions: readonly RequirementsQuestionDraft[];
}>;

export type RequirementsTaskSummary = Readonly<{
  title: string;
  goal: string;
  scope: readonly string[];
  actors: readonly string[];
  systems: readonly string[];
  qaFocus: readonly string[];
  coverage: string;
}>;

export type RequirementsTaskSummaryPageStatus =
  | "not_requested"
  | "skipped"
  | "blocked_by_policy"
  | "created"
  | "updated"
  | "failed"
  | "conflict";

export type RequirementsTaskSummaryPage = Readonly<{
  status: RequirementsTaskSummaryPageStatus;
  requested: boolean;
  title: string | null;
  rootSlug: string | null;
  pageSlug: string | null;
  url: string | null;
  errorCode: string | null;
  safeMessage: string | null;
  completedAt: string;
}>;

export type RequirementsReviewDraftArtifact = Readonly<{
  taskSummary: RequirementsTaskSummary;
  executiveSummary: string;
  risks: readonly RequirementsFindingDraft[];
  ambiguities: readonly RequirementsFindingDraft[];
  contradictions: readonly RequirementsFindingDraft[];
  gaps: readonly RequirementsFindingDraft[];
  dependencies: readonly RequirementsFindingDraft[];
  nonTestableAreas: readonly RequirementsFindingDraft[];
  criticalChecks: readonly RequirementsFindingDraft[];
  questions: readonly RequirementsQuestionDraft[];
  reviewAnalyticsFocus?: ReviewAnalyticsFocus | null;
}>;

export type RequirementsFinding = Readonly<{
  id?: string;
  title: string;
  description: string;
  impact: string;
  action: string;
  severity: ReviewSeverity;
  sourceIds: readonly string[];
  evidenceRefs: readonly RequirementsEvidenceReference[];
}>;

export type RequirementsQuestion = Readonly<{
  id?: string;
  question: string;
  rationale: string;
  sourceIds: readonly string[];
  evidenceRefs: readonly RequirementsEvidenceReference[];
}>;

export type RequirementsReviewArtifact = Readonly<{
  taskSummary: RequirementsTaskSummary;
  taskSummaryPage: RequirementsTaskSummaryPage | null;
  executiveSummary: string;
  risks: readonly RequirementsFinding[];
  ambiguities: readonly RequirementsFinding[];
  contradictions: readonly RequirementsFinding[];
  gaps: readonly RequirementsFinding[];
  dependencies: readonly RequirementsFinding[];
  nonTestableAreas: readonly RequirementsFinding[];
  criticalChecks: readonly RequirementsFinding[];
  questions: readonly RequirementsQuestion[];
  reviewAnalyticsFocus?: ReviewAnalyticsFocus | null;
  sourceLedger?: AiArtifactSourceLedger;
  coverageMap?: readonly AiCoverageMapEntry[];
  chunkManifest?: readonly AiChunkManifestEntry[];
}>;


export type RequirementsReviewGenerationResult = Readonly<{
  artifact: RequirementsReviewArtifact;
  aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
}>;
