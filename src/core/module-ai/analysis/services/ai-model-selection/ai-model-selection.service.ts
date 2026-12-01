import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import {
  AI_CANONICAL_MODEL_BY_ID,
  AI_MODEL_CAPABILITIES,
} from "../../constants/ai-completions/ai-completions.constants";
import {
  AI_EXTERNAL_AUTO_MODEL_ID,
  AI_INTERNAL_AUTO_MODEL_ID,
  AI_SELECTABLE_EXTERNAL_MODEL_IDS,
  AI_SELECTABLE_INTERNAL_MODEL_IDS,
} from "../../constants/ai-model-selection/ai-model-selection.constants";
import type {
  AiFamilyRole,
  AiModelCapabilities,
  AiModelProviderScope,
} from "../../types/ai-completions/ai-completions.types";
import type {
  AiModelExecutionMode,
  AiModelSelection,
  AiModelSelectionInput,
} from "../../types/ai-model-selection/ai-model-selection.types";

@Injectable()
export class AiModelSelectionService {
  public constructor(private readonly config: AppConfigService) {}

  // Client input crosses the trust boundary here. When the client does not
  // choose a mode explicitly, the backend-wide AI_PROVIDER decides the default.
  normalize(input: AiModelSelectionInput | null | undefined): AiModelSelection {
    const mode = input?.mode ?? this.defaultExecutionMode();
    const rawModelId = input?.modelId?.trim() || this.defaultModelForMode(mode);

    this.assertSelectableModel(mode, rawModelId);

    return {
      mode,
      modelId:
        mode === "internal"
          ? this.normalizeInternalModelId(rawModelId)
          : this.normalizeExternalModelId(rawModelId),
    };
  }

  resolveCandidateModels(
    role: AiFamilyRole,
    selectionInput: AiModelSelectionInput | null | undefined,
  ): readonly string[] {
    const selection = this.normalize(selectionInput);

    if (role === "coder") {
      return this.uniqueModels([
        this.config.ai.internalCoderModelId,
        this.config.ai.internalFallbackModelId,
      ]);
    }

    if (selection.mode === "internal") {
      return this.resolveInternalCandidates(role, selection.modelId);
    }

    return this.resolveExternalCandidates(role, selection.modelId);
  }

  resolveExternalAcceptanceModel(
    selectionInput: AiModelSelectionInput | null | undefined,
  ): string | null {
    const selection = this.normalize(selectionInput);
    if (selection.mode !== "external") {
      return null;
    }

    const model = selection.modelId === AI_EXTERNAL_AUTO_MODEL_ID
      ? this.config.ai.externalAcceptanceModelIds[0] ?? this.config.ai.externalAcceptanceModelId
      : selection.modelId;

    return this.isSelectableCanonicalModel("external", this.resolveCanonicalModel(model))
      ? this.resolveCanonicalModel(model)
      : null;
  }

  providerScopeForModel(model: string): AiModelProviderScope | null {
    return this.resolveCapabilities(model)?.providerScope ?? null;
  }

  private resolveInternalCandidates(
    role: AiFamilyRole,
    selectedModelId: string,
  ): readonly string[] {
    const selected = selectedModelId === AI_INTERNAL_AUTO_MODEL_ID ? [] : [selectedModelId];

    if (role === "requirements_review") {
      return this.uniqueModels([
        ...selected,
        ...this.config.ai.internalReviewModelIds,
        ...this.config.ai.internalSovereignModelIds,
        ...this.config.ai.internalTestCasesModelIds,
      ]);
    }

    if (role === "requirements_review_qa_focus") {
      return this.uniqueModels([
        ...selected,
        ...this.config.ai.internalReviewModelIds,
        ...this.config.ai.internalSovereignModelIds,
        this.config.ai.internalFallbackModelId,
      ]);
    }

    if (role === "test_cases") {
      return this.uniqueModels([
        ...selected,
        ...this.config.ai.internalTestCasesModelIds,
        ...this.config.ai.internalReviewModelIds,
      ]);
    }

    return this.uniqueModels([
      ...selected,
      ...this.config.ai.internalSovereignModelIds,
      this.config.ai.internalFallbackModelId,
      this.config.ai.internalModelId,
    ]);
  }

  private resolveExternalCandidates(
    role: AiFamilyRole,
    selectedModelId: string,
  ): readonly string[] {
    const configured = this.externalRoleCandidates(role);

    if (role === "requirements_review_qa_focus") {
      return this.uniqueModels([
        ...this.configuredExternalCandidates(configured),
        ...this.selectedExternalCandidates(selectedModelId),
      ]);
    }

    return this.uniqueModels([
      ...this.selectedExternalCandidates(selectedModelId),
      ...this.configuredExternalCandidates(configured),
    ]);
  }


  private externalRoleCandidates(role: AiFamilyRole): readonly string[] {
    if (role === "requirements_review") {
      return this.config.ai.externalReviewModelIds;
    }

    if (role === "test_cases") {
      return this.config.ai.externalTestCasesModelIds;
    }

    if (role === "requirements_review_qa_focus") {
      return this.config.ai.externalQaSummaryModelIds.length > 0
        ? this.config.ai.externalQaSummaryModelIds
        : this.config.ai.externalReviewModelIds;
    }

    if (role === "qa_summary_wiki") {
      return this.config.ai.externalQaSummaryModelIds;
    }

    if (role === "business_documentation") {
      return this.config.ai.externalBusinessDocumentationModelIds;
    }

    if (role === "final_artifact_review" || role === "external_acceptance") {
      return this.config.ai.externalFinalReviewModelIds.length > 0
        ? this.config.ai.externalFinalReviewModelIds
        : this.config.ai.externalAcceptanceModelIds;
    }

    return this.config.ai.externalSovereignModelIds;
  }

  private defaultExecutionMode(): AiModelExecutionMode {
    return this.config.ai.provider === "external" ? "external" : "internal";
  }

  private defaultModelForMode(mode: AiModelExecutionMode): string {
    return mode === "external"
      ? AI_EXTERNAL_AUTO_MODEL_ID
      : AI_INTERNAL_AUTO_MODEL_ID;
  }

  private assertSelectableModel(
    mode: AiModelExecutionMode,
    modelId: string,
  ): void {
    if (mode === "internal" && modelId === AI_INTERNAL_AUTO_MODEL_ID) {
      return;
    }
    if (mode === "external" && modelId === AI_EXTERNAL_AUTO_MODEL_ID) {
      return;
    }

    const canonicalModelId = this.resolveCanonicalModel(modelId);
    const capabilities = this.resolveCapabilities(canonicalModelId);

    if (!capabilities || capabilities.providerScope !== mode) {
      throw new DomainValidationError(
        "AI_MODEL_SELECTION_INVALID",
        "Selected AI model is not available for the requested execution mode",
        { mode },
      );
    }

    if (!this.isSelectableCanonicalModel(mode, canonicalModelId)) {
      throw new DomainValidationError(
        "AI_MODEL_SELECTION_UNAVAILABLE",
        "Selected AI model is disabled or unavailable",
        { mode },
      );
    }
  }

  private configuredExternalCandidates(models: readonly string[]): readonly string[] {
    return this.uniqueModels(models).filter((model) =>
      this.isSelectableCanonicalModel("external", model),
    );
  }

  private isSelectableCanonicalModel(
    mode: AiModelExecutionMode,
    canonicalModelId: string,
  ): boolean {
    const selectableModels = mode === "external"
      ? AI_SELECTABLE_EXTERNAL_MODEL_IDS
      : AI_SELECTABLE_INTERNAL_MODEL_IDS;

    return selectableModels.some((candidate) => candidate === canonicalModelId);
  }

  private resolveCapabilities(model: string): AiModelCapabilities | null {
    return AI_MODEL_CAPABILITIES[this.resolveCanonicalModel(model)] ?? null;
  }

  private resolveCanonicalModel(model: string): string {
    return AI_CANONICAL_MODEL_BY_ID[model] ?? model;
  }

  private normalizeExternalModelId(modelId: string): string {
    return modelId === AI_EXTERNAL_AUTO_MODEL_ID
      ? AI_EXTERNAL_AUTO_MODEL_ID
      : this.resolveCanonicalModel(modelId);
  }

  private normalizeInternalModelId(modelId: string): string {
    return modelId === AI_INTERNAL_AUTO_MODEL_ID
      ? AI_INTERNAL_AUTO_MODEL_ID
      : this.resolveCanonicalModel(modelId);
  }

  private selectedExternalCandidates(modelId: string): readonly string[] {
    return modelId === AI_EXTERNAL_AUTO_MODEL_ID ? [] : [modelId];
  }

  private uniqueModels(models: readonly string[]): readonly string[] {
    const seen = new Set<string>();
    const unique: string[] = [];

    for (const model of models) {
      const canonicalModel = this.resolveCanonicalModel(model.trim());
      if (
        !canonicalModel ||
        canonicalModel === AI_INTERNAL_AUTO_MODEL_ID ||
        canonicalModel === AI_EXTERNAL_AUTO_MODEL_ID ||
        seen.has(canonicalModel)
      ) {
        continue;
      }

      seen.add(canonicalModel);
      unique.push(canonicalModel);
    }

    return unique;
  }
}
