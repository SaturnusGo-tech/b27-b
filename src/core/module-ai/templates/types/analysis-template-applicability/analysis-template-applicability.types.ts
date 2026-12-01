import type { AnalysisTemplateSelection } from "../analysis-template/analysis-template.types";

export type AnalysisTemplateApplicabilityStatus =
  | "ready"
  | "warning"
  | "blocked";

export type AnalysisTemplateApplicabilityIssue = Readonly<{
  code: string;
  message: string;
}>;

export type AnalysisTemplateApplicabilityAssessment = Readonly<{
  status: AnalysisTemplateApplicabilityStatus;
  template: AnalysisTemplateSelection;
  blockingIssues: readonly AnalysisTemplateApplicabilityIssue[];
  warnings: readonly AnalysisTemplateApplicabilityIssue[];
}>;

export type AnalysisTemplateApplicabilityEvaluation = Readonly<{
  assessment: AnalysisTemplateApplicabilityAssessment;
  selection: AnalysisTemplateSelection;
}>;
