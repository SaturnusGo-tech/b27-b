import type { AnalysisModeTogglesDto } from "../../dto/analysis-mode-toggles/analysis-mode-toggles.dto";
import type { AnalysisMode } from "../analysis-mode/analysis-mode";

export type ModeTransportInput = Readonly<{
  mode?: AnalysisMode;
  modeToggles?: AnalysisModeTogglesDto;
}>;
