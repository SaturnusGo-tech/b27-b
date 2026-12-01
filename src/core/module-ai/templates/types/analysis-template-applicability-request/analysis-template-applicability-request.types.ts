import type {
  AnalysisDocumentationBindingInput,
  AnalysisTrackerReferenceInput,
} from "../../../sessions/types/analysis-session/analysis-session.types";
import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type { AnalysisTemplateCode } from "../analysis-template-code/analysis-template-code";

export type AnalysisTemplateApplicabilityRequest = Readonly<{
  trackerReferences: readonly AnalysisTrackerReferenceInput[];
  documentationBindings: readonly AnalysisDocumentationBindingInput[];
  mode: AnalysisMode;
  templateCode?: AnalysisTemplateCode;
}>;
