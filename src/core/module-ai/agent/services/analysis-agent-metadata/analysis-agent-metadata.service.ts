import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import {
  AI_EXTERNAL_CLAUDE_OPUS_4_5_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
  AI_EXTERNAL_CLAUDE_SONNET_4_0_MODEL,
  AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL,
  AI_EXTERNAL_GEMINI_3_1_PRO_MODEL,
  AI_EXTERNAL_GROK_4_MODEL,
  AI_EXTERNAL_MINIMAX_M2_7_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_1_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_2_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_4_MODEL,
  AI_EXTERNAL_QWEN_3_5_397B_MODEL,
  AI_EXTERNAL_QWEN_3_6_PLUS_MODEL,
  AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL,
  AI_INTERNAL_DEEPSEEK_V3_2_MODEL,
  AI_INTERNAL_DEEPSEEK_V4_FLASH_MODEL,
  AI_INTERNAL_GLM_4_7_MODEL,
  AI_INTERNAL_QWEN_397B_MODEL,
  AI_INTERNAL_QWEN_CODER_480B_MODEL,
} from "../../../analysis/constants/ai-completions/ai-completions.constants";
import { AiModelSelectionService } from "../../../analysis/services/ai-model-selection/ai-model-selection.service";
import type {
  AiFamilyRole,
  AiModelProviderScope,
} from "../../../analysis/types/ai-completions/ai-completions.types";
import type { AiModelSelection } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";
import { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type {
  AnalysisAgentModelUsage,
  AnalysisAgentRunMetadata,
} from "../../types/analysis-agent-metadata/analysis-agent-metadata.types";

const MODEL_LABELS: Readonly<Record<string, string>> = {
  [AI_EXTERNAL_GROK_4_MODEL]: "Grok 4",
  [AI_EXTERNAL_OPENAI_GPT_5_5_MODEL]: "OpenAI GPT-5.5",
  [AI_EXTERNAL_OPENAI_GPT_5_4_MODEL]: "OpenAI GPT-5.4",
  [AI_EXTERNAL_GEMINI_3_1_PRO_MODEL]: "Gemini 3.1 Pro",
  [AI_EXTERNAL_QWEN_3_6_PLUS_MODEL]: "Qwen3.6 Plus",
  [AI_EXTERNAL_MINIMAX_M2_7_MODEL]: "MiniMax M2.7",
  [AI_EXTERNAL_OPENAI_GPT_5_2_MODEL]: "OpenAI GPT-5.2",
  [AI_EXTERNAL_OPENAI_GPT_5_1_MODEL]: "OpenAI GPT-5.1",
  [AI_EXTERNAL_QWEN_3_5_397B_MODEL]: "Qwen3.5 397B",
  [AI_EXTERNAL_CLAUDE_OPUS_4_5_MODEL]: "Claude Opus 4.5",
  [AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL]: "Claude Opus 4.7",
  [AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL]: "Claude Opus 4.6",
  [AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL]: "Claude Sonnet 4.6",
  [AI_EXTERNAL_CLAUDE_SONNET_4_0_MODEL]: "Claude Sonnet 4",
  [AI_INTERNAL_DEEPSEEK_V4_FLASH_MODEL]: "DeepSeek V4 Flash",
  [AI_INTERNAL_GLM_4_7_MODEL]: "GLM 4.7",
  [AI_INTERNAL_DEEPSEEK_V3_2_MODEL]: "DeepSeek V3.2",
  [AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL]: "DeepSeek Terminus",
  [AI_INTERNAL_QWEN_397B_MODEL]: "Qwen 397B",
  [AI_INTERNAL_QWEN_CODER_480B_MODEL]: "Qwen Coder 480B",
};

const ROLE_LABELS: Readonly<Record<AiFamilyRole, string>> = {
  sovereign: "общий анализ",
  requirements_review: "аудит требований",
  requirements_review_qa_focus: "QA focus review",
  test_cases: "генерация тест-кейсов",
  qa_summary_wiki: "QA summary Wiki",
  business_documentation: "бизнес-документация",
  final_artifact_review: "финальный review артефактов",
  coder: "кодовый анализ",
  external_acceptance: "контроль результата",
};

@Injectable()
export class AnalysisAgentMetadataService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly modelSelection: AiModelSelectionService,
  ) {}

  build(input: Readonly<{
    mode: AnalysisMode;
    modelSelection: AiModelSelection;
  }>): AnalysisAgentRunMetadata {
    const normalized = this.modelSelection.normalize(input.modelSelection);
    const roles = this.resolveRoles(input.mode);
    const usageByModel = new Map<string, MutableModelUsage>();

    for (const role of roles) {
      for (const modelId of this.modelSelection.resolveCandidateModels(
        role,
        normalized,
      )) {
        this.addUsage(usageByModel, normalized.mode, modelId, role);
      }
    }

    const acceptanceModel = this.config.ai.externalAcceptanceEnabled
      ? this.modelSelection.resolveExternalAcceptanceModel(normalized)
      : null;
    if (acceptanceModel) {
      this.addUsage(
        usageByModel,
        normalized.mode,
        acceptanceModel,
        "external_acceptance",
      );
    }

    return {
      enabled: true,
      executionMode: normalized.mode,
      label:
        normalized.mode === "external"
          ? "Агент Sova: внешние модели"
          : "Агент Sova: внутренние модели",
      models: [...usageByModel.values()].map((usage) => ({
        providerScope: usage.providerScope,
        modelId: usage.modelId,
        label: usage.label,
        routeLabel: usage.routeLabel,
        roleLabels: usage.roleLabels,
      })),
    };
  }

  private addUsage(
    usageByModel: Map<string, MutableModelUsage>,
    selectedMode: AiModelSelection["mode"],
    modelId: string,
    role: AiFamilyRole,
  ): void {
    const providerScope = this.resolveProviderScope(modelId);
    const current = usageByModel.get(modelId);
    const roleLabel = ROLE_LABELS[role] as string;

    if (current) {
      if (!current.roleLabels.includes(roleLabel)) {
        current.roleLabels = [...current.roleLabels, roleLabel];
      }
      return;
    }

    usageByModel.set(modelId, {
      providerScope,
      modelId,
      label: MODEL_LABELS[modelId] ?? modelId,
      routeLabel: this.resolveRouteLabel(selectedMode, providerScope),
      roleLabels: [roleLabel],
    });
  }

  private resolveProviderScope(modelId: string): AiModelProviderScope {
    return this.modelSelection.providerScopeForModel(modelId) ?? "internal";
  }

  private resolveRouteLabel(
    selectedMode: AiModelSelection["mode"],
    providerScope: AiModelProviderScope,
  ): string {
    if (selectedMode === "external" && providerScope === "internal") {
      return "недопустимый internal fallback для external run";
    }

    return providerScope === "external"
      ? "внешний агент"
      : "внутренний агент";
  }

  private resolveRoles(mode: AnalysisMode): readonly AiFamilyRole[] {
    if (mode === AnalysisMode.RequirementsReview) {
      return ["requirements_review"];
    }

    if (mode === AnalysisMode.TestCasesOnly) {
      return ["test_cases"];
    }

    return ["requirements_review", "test_cases"];
  }
}

type MutableModelUsage = {
  providerScope: AiModelProviderScope;
  modelId: string;
  label: string;
  routeLabel: string;
  roleLabels: AnalysisAgentModelUsage["roleLabels"];
};
