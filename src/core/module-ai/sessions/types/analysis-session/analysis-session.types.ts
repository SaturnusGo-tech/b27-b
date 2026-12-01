import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import type { AiModelSelection } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";
import type { AnalysisContextCollection } from "../../../context/types/analysis-context-collection/analysis-context-collection.types";
import type { AnalysisWikiDocumentationRequest } from "../../../documentation/types/analysis-documentation/analysis-documentation.types";
import type { AnalysisTemplateSelection } from "../../../templates/types/analysis-template/analysis-template.types";
import type { AnalysisPipelineDraft } from "../analysis-pipeline-draft/analysis-pipeline-draft.types";
import type { AnalysisMode } from "../analysis-mode/analysis-mode";
import type { AnalysisSessionStatus } from "../analysis-session-status/analysis-session-status";
import type { AnalysisStage } from "../analysis-stage/analysis-stage";

export type AnalysisTrackerReferenceInput = Readonly<{
  reference: string;
  includeChildTasks: boolean;
}>;

export type AnalysisDocumentationBindingInput = Readonly<{
  documentationUrl: string;
  trackerReference: string;
}>;

export type CreateAnalysisSessionInput = Readonly<{
  displayName?: string | null;
  trackerReferences: readonly AnalysisTrackerReferenceInput[];
  documentationBindings: readonly AnalysisDocumentationBindingInput[];
  mode: AnalysisMode;
  modelSelection: AiModelSelection;
  language: "ru" | "en";
  template: AnalysisTemplateSelection;
  populateTrackerTask: boolean;
  publishTestCasesToTms: boolean;
  wikiDocumentation: AnalysisWikiDocumentationRequest;
  idempotencyKey: string | null;
}>;

export type AnalysisWarning = Readonly<{
  code: string;
  message: string;
  sourceId?: string;
}>;

export type AnalysisFailure = Readonly<{
  code: string;
  message: string;
}>;

export type AnalysisSessionRecord = Readonly<{
  sessionId: string;
  mode: AnalysisMode;
  status: AnalysisSessionStatus;
  stage: AnalysisStage;
  revision: number;
  idempotencyKey: string | null;
  request: CreateAnalysisSessionInput;
  sourceContext: AnalysisContextCollection | null;
  result: AnalysisResultArtifact | null;
  warnings: readonly AnalysisWarning[];
  error: AnalysisFailure | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}>;

export type AnalysisSessionWorkflowResponse = AnalysisSessionRecord &
  Readonly<{
    workflow: AnalysisPipelineDraft;
  }>;
