import type { AiModelProviderScope } from "../../../analysis/types/ai-completions/ai-completions.types";
import type { AiModelExecutionMode } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";

export type AnalysisAgentModelUsage = Readonly<{
  providerScope: AiModelProviderScope;
  modelId: string;
  label: string;
  routeLabel: string;
  roleLabels: readonly string[];
}>;

export type AnalysisAgentRunMetadata = Readonly<{
  enabled: boolean;
  executionMode: AiModelExecutionMode;
  label: string;
  models: readonly AnalysisAgentModelUsage[];
}>;
