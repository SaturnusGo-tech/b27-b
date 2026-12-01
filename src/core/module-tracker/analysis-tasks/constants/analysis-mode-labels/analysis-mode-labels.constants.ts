import { AnalysisMode } from "../../../../module-ai/sessions/types/analysis-mode/analysis-mode";

export const TRACKER_ANALYSIS_MODE_LABELS: Readonly<
  Record<AnalysisMode, string>
> = {
  [AnalysisMode.RequirementsReview]: "Ревью требований",
  [AnalysisMode.RequirementsReviewAndTestCases]:
    "Ревью требований и тест-кейсы",
  [AnalysisMode.TestCasesOnly]: "Тест-кейсы",
};
