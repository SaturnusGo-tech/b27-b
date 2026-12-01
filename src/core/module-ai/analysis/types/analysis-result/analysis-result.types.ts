import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type { SourceContextIndex } from  "../../../context/types/source-context/model/source-context.types";
import type { AiOutboundAnonymizationAuditRecord } from "../ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { AnalysisDocumentationArtifact } from "../../../documentation/types/analysis-documentation/analysis-documentation.types";
import type { RequirementsReviewArtifact } from "../requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../test-cases/test-cases.types";
import type { ReviewAnalyticsFocus } from "../review-analytics-focus/review-analytics-focus.types";
import type { TmsPublicationReceipt } from "../../../../module-test-management/tms-boundary/types/tms-publication/tms-publication.types";

export type AnalysisScopeResultArtifact = Readonly<{
  scopeId: string;
  scopeIndex: number;
  scopesTotal: number;
  trackerKey: string;
  trackerReference: string;
  trackerTitle: string | null;
  documentationCount: number;
  sourceIndex: SourceContextIndex;
  requirementsReview: RequirementsReviewArtifact | null;
  topIssuesRequirementsReview?: RequirementsReviewArtifact | null;
  reviewAnalyticsFocus?: ReviewAnalyticsFocus | null;
  testCases: TestCasesArtifact | null;
  documentation: AnalysisDocumentationArtifact | null;
  tmsPublication?: TmsPublicationReceipt | null;
  aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
  generatedAt: string;
}>;

export type AnalysisResultArtifact = Readonly<{
  mode: AnalysisMode;
  sourceIndex: SourceContextIndex;
  scopes: readonly AnalysisScopeResultArtifact[];
  requirementsReview: RequirementsReviewArtifact | null;
  topIssuesRequirementsReview?: RequirementsReviewArtifact | null;
  reviewAnalyticsFocus?: ReviewAnalyticsFocus | null;
  testCases: TestCasesArtifact | null;
  documentation: AnalysisDocumentationArtifact | null;
  tmsPublication?: TmsPublicationReceipt | null;
  aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
  generatedAt: string;
}>;
