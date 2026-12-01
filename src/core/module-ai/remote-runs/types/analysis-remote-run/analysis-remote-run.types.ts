import type { AiModelSelectionInput } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";
import type { AnalysisStage } from "../../../sessions/types/analysis-stage/analysis-stage";
import type { AnalysisSessionStatus } from "../../../sessions/types/analysis-session-status/analysis-session-status";
import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type { AnalysisTemplateCode } from "../../../templates/types/analysis-template-code/analysis-template-code";

export type AnalysisRemoteRunScenarioId =
  | "sova_ai_pay_attention_run_shift_left"
  | "sova_ai_pay_attention_run_audit"
  | "sova_ai_pay_attention_run_test_cases"
  | "sova_ai_pay_attention_run_audit_and_test_cases";

export type AnalysisRemoteRunAllowedOverride =
  | "includeChildTasks"
  | "language"
  | "modelSelection"
  | "wikiDocumentation";

export type AnalysisRemoteRunScenario = Readonly<{
  id: AnalysisRemoteRunScenarioId;
  triggerTag: AnalysisRemoteRunScenarioId;
  title: string;
  description: string;
  mode: AnalysisMode;
  templateCode: AnalysisTemplateCode;
  populateTrackerTask: boolean;
  includeChildTasks: boolean;
  language: "ru" | "en";
  modelSelection: AiModelSelectionInput;
  allowedOverrides: readonly AnalysisRemoteRunAllowedOverride[];
}>;

export type AnalysisRemoteRunResponse = Readonly<{
  accepted: true;
  scenarioId: AnalysisRemoteRunScenarioId;
  triggerTag: AnalysisRemoteRunScenarioId;
  trackerReference: string;
  sessionId: string;
  status: AnalysisSessionStatus;
  stage: AnalysisStage;
  idempotencyKey: string | null;
  mode: AnalysisMode;
  templateCode: AnalysisTemplateCode;
  templateVersion: string;
  populateTrackerTask: boolean;
  modelSelection: Readonly<{
    mode: "internal" | "external";
    modelId: string;
  }>;
  webUrl: string;
  createdAt: string;
  updatedAt: string;
}>;
