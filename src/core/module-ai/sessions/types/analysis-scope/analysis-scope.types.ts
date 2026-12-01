import type { AiOutboundAnonymizationAuditRecord } from "../../../analysis/types/ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { AiModelSelection } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";
import type { RequirementsReviewArtifact } from "../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../analysis/types/test-cases/test-cases.types";
import type { AnalysisScopeContextSnapshot } from "../../../context/types/analysis-context-collection/analysis-context-collection.types";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { AnalysisDocumentationArtifact } from "../../../documentation/types/analysis-documentation/analysis-documentation.types";
import type { ResolvedAnalysisTemplate } from "../../../templates/types/analysis-template/analysis-template.types";
import type {
  BoundDocumentationSource,
  DocumentationBindingAcquisitionResult,
  NormalizedDocumentationBinding,
} from "../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type { NormalizedTrackerReference } from "../../../../../sub-modules/sources/references/types/tracker-reference/tracker-reference.types";
import type { TrackerAcquisitionResult } from "../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";
import type { TmsPublicationReceipt } from "../../../../module-test-management/tms-boundary/types/tms-publication/tms-publication.types";
import type { AnalysisMode } from "../analysis-mode/analysis-mode";

export type AnalysisScopePlan = Readonly<{
  scopeId: string;
  scopeIndex: number;
  scopesTotal: number;
  root: NormalizedTrackerReference;
  documentationBindings: readonly NormalizedDocumentationBinding[];
}>;

export type AnalysisScopeExecutionOptions = Readonly<{
  mode: AnalysisMode;
  modelSelection: AiModelSelection;
  language: "ru" | "en";
  template: ResolvedAnalysisTemplate;
}>;

export type AnalysisScopeExecutionResult = Readonly<{
  plan: AnalysisScopePlan;
  tracker: TrackerAcquisitionResult;
  boundDocumentation: readonly BoundDocumentationSource[];
  contextSnapshot: AnalysisScopeContextSnapshot;
  requirementsReview: RequirementsReviewArtifact | null;
  testCases: TestCasesArtifact | null;
  documentation: AnalysisDocumentationArtifact | null;
  tmsPublication?: TmsPublicationReceipt | null;
  aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
  generatedAt: string;
}>;


export type AnalysisScopeAcquisitionResult = Readonly<{
  tracker: TrackerAcquisitionResult;
  documentation: DocumentationBindingAcquisitionResult;
  context: SourceContext;
}>;

export type AnalysisScopeGeneratedArtifacts = Readonly<{
  requirementsReview: RequirementsReviewArtifact | null;
  testCases: TestCasesArtifact | null;
  documentation: AnalysisDocumentationArtifact | null;
  aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
}>;
