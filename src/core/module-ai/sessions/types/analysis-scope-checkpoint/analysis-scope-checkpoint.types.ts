import type { AnalysisAgentObservation } from "../../../agent/types/analysis-agent/analysis-agent.types";
import type { AiOutboundAnonymizationAuditRecord } from "../../../analysis/types/ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { RequirementsReviewArtifact } from "../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../analysis/types/test-cases/test-cases.types";
import type { VlmVisualPreview } from "../../../vlm/services/vlm-context-enrichment/vlm-context-enrichment.service";
import type {
  AnalysisScopeAcquisitionResult,
  AnalysisScopeExecutionResult,
  AnalysisScopeGeneratedArtifacts,
} from "../analysis-scope/analysis-scope.types";
import type { AnalysisDocumentationArtifact } from "../../../documentation/types/analysis-documentation/analysis-documentation.types";
import type { TmsPublicationReceipt } from "../../../../module-test-management/tms-boundary/types/tms-publication/tms-publication.types";
import type { AiArtifactStreamKind, AiChunkManifestEntry } from "../../../analysis/types/ai-orchestration/ai-orchestration.types";

export const ANALYSIS_ARTIFACT_REQUIREMENTS_REVIEW_CHECKPOINT =
  "analysis_artifact_requirements_review" as const;

export const ANALYSIS_ARTIFACT_TEST_CASES_CHECKPOINT =
  "analysis_artifact_test_cases" as const;

export type AnalysisScopeCheckpointStatus = "completed";

export type AnalysisScopeCheckpointKey =
  | string
  | typeof ANALYSIS_ARTIFACT_REQUIREMENTS_REVIEW_CHECKPOINT
  | typeof ANALYSIS_ARTIFACT_TEST_CASES_CHECKPOINT;

export type AnalysisScopeAiChunkCheckpointPayload = Readonly<{
  streamKind: AiArtifactStreamKind;
  chunkId: string;
  fingerprint: string;
  manifest: AiChunkManifestEntry;
  result: unknown;
  savedAt: string;
}>;

export type AnalysisScopeCheckpointPayload = Readonly<{
  acquisition?: AnalysisScopeAcquisitionResult;
  artifacts?: AnalysisScopeGeneratedArtifacts;
  documentation?: AnalysisDocumentationArtifact | null;
  tmsPublication?: TmsPublicationReceipt | null;
  visualPreviews?: readonly VlmVisualPreview[];
  requirementsReviewArtifact?: RequirementsReviewArtifact | null;
  requirementsReviewAuditTrail?: readonly AiOutboundAnonymizationAuditRecord[];
  testCasesArtifact?: TestCasesArtifact | null;
  testCasesAuditTrail?: readonly AiOutboundAnonymizationAuditRecord[];
  executionResult?: AnalysisScopeExecutionResult;
  aiChunkCheckpoint?: AnalysisScopeAiChunkCheckpointPayload;
}>;

export type AnalysisScopeCheckpointRecord = Readonly<{
  sessionId: string;
  scopeId: string;
  checkpointKey: AnalysisScopeCheckpointKey;
  status: AnalysisScopeCheckpointStatus;
  payload: AnalysisScopeCheckpointPayload;
  observation: AnalysisAgentObservation | null;
  createdAt: string;
  updatedAt: string;
}>;

export type AnalysisScopeCheckpointRow = Readonly<{
  session_id: string;
  scope_id: string;
  checkpoint_key: string;
  status: string;
  payload_json: string;
  observation_json: string | null;
  created_at: string;
  updated_at: string;
}>;
