import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AiModelHealthcheckService } from "../../../diagnostics/services/ai-model-healthcheck/ai-model-healthcheck.service";
import type { AiModelHealthcheckStatus } from "../../../diagnostics/types/analysis-problem.types";
import {
  AI_CANONICAL_MODEL_BY_ID,
  AI_CHAT_COMPLETION_ENDPOINTS,
  AI_MODEL_CAPABILITIES,
  AI_ROLE_MAX_OUTPUT_TOKENS,
} from "../../constants/ai-completions/ai-completions.constants";
import type {
  AiFamilyRole,
  AiModelCapabilities,
} from "../../types/ai-completions/ai-completions.types";
import type {
  AiModelExecutionPool,
  AiModelPoolEligibility,
  AiModelPoolEntry,
  AiModelPoolExclusionReason,
  AiModelSelectionInput,
} from "../../types/ai-model-selection/ai-model-selection.types";
import { AiModelSelectionService } from "../ai-model-selection/ai-model-selection.service";

@Injectable()
export class AiModelPoolService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly modelSelection: AiModelSelectionService,
    private readonly healthcheck: AiModelHealthcheckService,
  ) {}

  resolvePool(
    role: AiFamilyRole,
    selectionInput: AiModelSelectionInput | null | undefined,
  ): AiModelExecutionPool {
    const selection = this.modelSelection.normalize(selectionInput);
    const healthSnapshot = this.healthcheck.snapshot();
    const statuses = new Map(
      healthSnapshot.models.map((status) => [status.model, status] as const),
    );
    const entries = this.modelSelection
      .resolveCandidateModels(role, selection)
      .map((model) => this.toEntry(role, selection.mode, model, statuses.get(model) ?? null))
      .filter((entry): entry is AiModelPoolEntry => entry !== null);

    return {
      role,
      mode: selection.mode,
      primary: entries.filter((entry) => entry.eligibility === "primary"),
      backups: entries.filter((entry) => entry.eligibility === "backup"),
      excluded: entries.filter((entry) => entry.eligibility === "excluded"),
    };
  }

  private toEntry(
    role: AiFamilyRole,
    mode: "internal" | "external",
    model: string,
    status: AiModelHealthcheckStatus | null,
  ): AiModelPoolEntry | null {
    const canonicalModel = this.resolveCanonicalModel(model);
    const capabilities = AI_MODEL_CAPABILITIES[canonicalModel];
    if (!capabilities) {
      return null;
    }

    const endpoint = AI_CHAT_COMPLETION_ENDPOINTS[canonicalModel];
    if (!endpoint || capabilities.providerScope !== mode) {
      return null;
    }

    const eligibility = this.resolveEligibility(status);
    const exclusionReason = this.resolveExclusionReason(status, eligibility);
    const outputTokenBudget = Math.min(
      this.config.openAiLimits.maxOutputTokens,
      AI_ROLE_MAX_OUTPUT_TOKENS[role],
      capabilities.maxOutputTokens,
    );

    return {
      model: canonicalModel,
      providerScope: capabilities.providerScope,
      role,
      eligibility,
      exclusionReason,
      endpoint,
      endpointKind: capabilities.endpointKind,
      vendor: capabilities.vendor,
      contextLength: capabilities.contextLength,
      maxOutputTokens: capabilities.maxOutputTokens,
      contextBudgetChars: this.resolveContextBudgetChars(capabilities, outputTokenBudget),
      outputTokenBudget,
      maxConcurrentJobsPerModel: Math.max(
        1,
        this.config.ai.orchestration.maxParallelChunksPerModel,
      ),
      structuredOutputMode: capabilities.structuredOutputMode,
      canStructuredOutput: capabilities.structuredOutputMode === "json_schema",
      canReasoningParam:
        capabilities.supportedRequestParams.includes("reasoning") ||
        capabilities.supportedRequestParams.includes("reasoning_effort"),
      healthcheck: status
        ? {
            ok: status.ok,
            checkedAt: status.checkedAt,
            statusCode: status.statusCode,
            code: status.code,
            failureKind: status.failureKind ?? null,
          }
        : null,
    };
  }

  private resolveEligibility(
    status: AiModelHealthcheckStatus | null,
  ): AiModelPoolEligibility {
    if (!status) {
      return this.config.ai.orchestration.requireHealthyPrimaryModels
        ? "backup"
        : "primary";
    }

    if (status.ok) {
      return "primary";
    }

    if (status.statusCode === 404 || status.failureKind === "endpoint_not_found") {
      return "excluded";
    }

    if (
      status.statusCode === 400 ||
      status.failureKind === "unsupported_request"
    ) {
      return "excluded";
    }

    if (status.checkedAt === null) {
      return this.config.ai.orchestration.requireHealthyPrimaryModels
        ? "backup"
        : "primary";
    }

    return "backup";
  }

  private resolveExclusionReason(
    status: AiModelHealthcheckStatus | null,
    eligibility: AiModelPoolEligibility,
  ): AiModelPoolExclusionReason | null {
    if (eligibility !== "excluded") {
      return null;
    }

    if (status?.statusCode === 404 || status?.failureKind === "endpoint_not_found") {
      return "healthcheck_endpoint_not_found";
    }

    if (status?.statusCode === 400 || status?.failureKind === "unsupported_request") {
      return "healthcheck_unsupported_request";
    }

    if (status?.failureKind === "contract_failure") {
      return "healthcheck_contract_failure";
    }

    return "healthcheck_failed";
  }

  private resolveContextBudgetChars(
    capabilities: AiModelCapabilities,
    outputTokenBudget: number,
  ): number {
    const reservedTokens = outputTokenBudget + 16_000;
    const promptTokenBudget = Math.max(capabilities.contextLength - reservedTokens, 8_000);
    return Math.floor(promptTokenBudget * 3.2);
  }

  private resolveCanonicalModel(model: string): string {
    return AI_CANONICAL_MODEL_BY_ID[model] ?? model;
  }
}
