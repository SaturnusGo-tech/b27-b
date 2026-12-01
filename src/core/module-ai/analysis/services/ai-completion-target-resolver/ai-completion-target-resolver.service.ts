import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import {
  AI_CANONICAL_MODEL_BY_ID,
  AI_CHAT_COMPLETION_ENDPOINTS,
  AI_MODEL_CAPABILITIES,
  AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
  AI_REQUIREMENTS_REVIEW_QA_FOCUS_SCHEMA_NAME,
  AI_ROLE_MAX_OUTPUT_TOKENS,
  AI_ROLE_RUNTIME_POLICIES,
  AI_TEST_CASES_SCHEMA_NAME,
} from "../../constants/ai-completions/ai-completions.constants";
import type {
  AiFamilyRole,
  AiModelCapabilities,
  AiModelTarget,
  AiProvider,
  AiReasoningEffort,
  AiRuntimePolicy,
} from "../../types/ai-completions/ai-completions.types";
import type {
  AiModelExecutionPool,
  AiModelPoolEntry,
  AiModelSelectionInput,
} from "../../types/ai-model-selection/ai-model-selection.types";
import { AiModelPoolService } from "../ai-model-pool/ai-model-pool.service";
import { AiModelSelectionService } from "../ai-model-selection/ai-model-selection.service";

@Injectable()
export class AiCompletionTargetResolverService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly modelSelection: AiModelSelectionService,
    private readonly modelPool?: AiModelPoolService,
  ) {}

  // Normalized client selection is resolved into backend-owned execution pools.
  // External mode never receives internal fallbacks; internal mode never receives
  // external models unless a dedicated external acceptance stage requests them.
  resolveCandidates(
    schemaName: string,
    selection?: AiModelSelectionInput | null,
  ): readonly AiModelTarget[] {
    const role = this.resolveRole(schemaName);
    const pool = this.resolveExecutionPool(role, selection);
    const candidates = [...pool.primary, ...pool.backups];

    return candidates.map((entry) => this.createTarget(role, entry.model));
  }

  resolveExecutionPool(
    role: AiFamilyRole,
    selection?: AiModelSelectionInput | null,
  ): AiModelExecutionPool {
    if (this.modelPool) {
      return this.modelPool.resolvePool(role, selection);
    }

    const normalized = this.modelSelection.normalize(selection);
    const primary = this.modelSelection
      .resolveCandidateModels(role, normalized)
      .map((model) => this.createPoolEntry(role, normalized.mode, model))
      .filter((entry): entry is AiModelPoolEntry => entry !== null);

    return {
      role,
      mode: normalized.mode,
      primary,
      backups: [],
      excluded: [],
    };
  }

  resolveExternalAcceptanceTarget(
    selection?: AiModelSelectionInput | null,
  ): AiModelTarget | null {
    if (!this.config.ai.externalAcceptanceEnabled) {
      return null;
    }

    const model = this.modelSelection.resolveExternalAcceptanceModel(selection);
    if (!model) {
      return null;
    }

    return this.createTarget(
      "external_acceptance",
      model,
      "preserve_context_semantics",
    );
  }

  createTargetForRole(
    role: AiFamilyRole,
    model: string,
    outboundAnonymizationMode?: AiModelTarget["outboundAnonymizationMode"],
  ): AiModelTarget {
    return this.createTarget(role, model, outboundAnonymizationMode);
  }

  resolveRole(schemaName: string): AiFamilyRole {
    if (this.config.ai.provider === "internal_coder") {
      return "coder";
    }

    if (schemaName === AI_REQUIREMENTS_REVIEW_SCHEMA_NAME) {
      return "requirements_review";
    }

    if (schemaName === AI_REQUIREMENTS_REVIEW_QA_FOCUS_SCHEMA_NAME) {
      return "requirements_review_qa_focus";
    }

    if (schemaName === AI_TEST_CASES_SCHEMA_NAME) {
      return "test_cases";
    }

    if (schemaName === "analysis_review_summary_wiki") {
      return "qa_summary_wiki";
    }

    if (schemaName === "analysis_documentation_draft") {
      return "business_documentation";
    }

    if (schemaName === "final_artifact_review") {
      return "final_artifact_review";
    }

    return "sovereign";
  }

  private createPoolEntry(
    role: AiFamilyRole,
    mode: "internal" | "external",
    model: string,
  ): AiModelPoolEntry | null {
    const canonicalModel = this.resolveCanonicalModel(model);
    const capabilities = AI_MODEL_CAPABILITIES[canonicalModel];
    const endpoint = AI_CHAT_COMPLETION_ENDPOINTS[canonicalModel];
    if (!capabilities || !endpoint || capabilities.providerScope !== mode) {
      return null;
    }

    const outputTokenBudget = Math.min(
      this.config.openAiLimits.maxOutputTokens,
      AI_ROLE_MAX_OUTPUT_TOKENS[role],
      capabilities.maxOutputTokens,
    );

    return {
      model: canonicalModel,
      providerScope: capabilities.providerScope,
      role,
      eligibility: "primary",
      exclusionReason: null,
      endpoint,
      endpointKind: capabilities.endpointKind,
      vendor: capabilities.vendor,
      contextLength: capabilities.contextLength,
      maxOutputTokens: capabilities.maxOutputTokens,
      contextBudgetChars: Math.floor(
        Math.max(capabilities.contextLength - outputTokenBudget - 16_000, 8_000) * 3.2,
      ),
      outputTokenBudget,
      maxConcurrentJobsPerModel: Math.max(
        1,
        this.config.ai.orchestration?.maxParallelChunksPerModel ?? 1,
      ),
      structuredOutputMode: capabilities.structuredOutputMode,
      canStructuredOutput: capabilities.structuredOutputMode === "json_schema",
      canReasoningParam:
        capabilities.supportedRequestParams.includes("reasoning") ||
        capabilities.supportedRequestParams.includes("reasoning_effort"),
      healthcheck: null,
    };
  }

  private createTarget(
    role: AiFamilyRole,
    model: string,
    outboundAnonymizationMode?: AiModelTarget["outboundAnonymizationMode"],
  ): AiModelTarget {
    const canonicalModel = this.resolveCanonicalModel(model);
    const capabilities = this.resolveCapabilities(canonicalModel);
    const endpoint = this.resolveEndpoint(canonicalModel);
    const runtimePolicy = this.resolveRuntimePolicy(role, canonicalModel);

    return {
      provider: this.resolveProvider(capabilities),
      role,
      model: canonicalModel,
      canonicalModel,
      endpoint,
      endpointKind: capabilities.endpointKind,
      vendor: capabilities.vendor,
      contextLength: capabilities.contextLength,
      maxOutputTokens: capabilities.maxOutputTokens,
      canStructuredOutput: capabilities.structuredOutputMode === "json_schema",
      canReasoningParam:
        capabilities.supportedRequestParams.includes("reasoning") ||
        capabilities.supportedRequestParams.includes("reasoning_effort"),
      structuredOutputMode: capabilities.structuredOutputMode,
      runtimePolicy,
      supportedRequestParams: capabilities.supportedRequestParams,
      ...(capabilities.providerScope === "external"
        ? {
            outboundAnonymizationMode:
              outboundAnonymizationMode ?? "preserve_context_semantics",
          }
        : {}),
    };
  }

  private resolveProvider(capabilities: AiModelCapabilities): AiProvider {
    if (capabilities.providerScope === "external") {
      return "external";
    }

    return this.config.ai.provider === "internal_coder"
      ? "internal_coder"
      : "internal";
  }

  private resolveEndpoint(model: string): string {
    const endpoint = AI_CHAT_COMPLETION_ENDPOINTS[model];
    if (!endpoint) {
      throw new DomainValidationError(
        "AI_MODEL_ENDPOINT_UNAVAILABLE",
        "Selected AI model does not have a configured endpoint",
        { model },
      );
    }

    return endpoint;
  }

  private resolveRuntimePolicy(
    role: AiFamilyRole,
    model: string,
  ): AiRuntimePolicy {
    const capabilities = this.resolveCapabilities(model);
    const rolePolicy = AI_ROLE_RUNTIME_POLICIES[role];

    return {
      temperature: Math.min(rolePolicy.temperature, capabilities.defaultTemperature),
      reasoningEffort: this.resolveReasoningEffort(rolePolicy, capabilities),
      requestTimeoutMs: this.resolveRequestTimeoutMs(role, capabilities),
    };
  }

  private resolveReasoningEffort(
    rolePolicy: AiRuntimePolicy,
    capabilities: AiModelCapabilities,
  ): AiReasoningEffort | null {
    if (
      !capabilities.supportedRequestParams.includes("reasoning") &&
      !capabilities.supportedRequestParams.includes("reasoning_effort")
    ) {
      return null;
    }

    return rolePolicy.reasoningEffort ?? capabilities.defaultReasoningEffort;
  }

  private resolveRequestTimeoutMs(
    role: AiFamilyRole,
    capabilities: AiModelCapabilities,
  ): number {
    if (
      capabilities.providerScope === "external" &&
      (role === "requirements_review" ||
        role === "requirements_review_qa_focus" ||
        role === "test_cases" ||
        role === "qa_summary_wiki" ||
        role === "business_documentation" ||
        role === "final_artifact_review" ||
        role === "external_acceptance")
    ) {
      return this.config.openAiLimits.externalReasoningRequestTimeoutMs;
    }

    if (
      role === "requirements_review" ||
      role === "requirements_review_qa_focus" ||
      role === "test_cases"
    ) {
      return this.config.openAiLimits.internalReasoningRequestTimeoutMs;
    }

    return AI_ROLE_RUNTIME_POLICIES[role].requestTimeoutMs;
  }

  private resolveCapabilities(model: string): AiModelCapabilities {
    const canonicalModel = this.resolveCanonicalModel(model);
    const capabilities = AI_MODEL_CAPABILITIES[canonicalModel];
    if (!capabilities) {
      throw new DomainValidationError(
        "AI_MODEL_CAPABILITIES_UNAVAILABLE",
        "Selected AI model does not have capability metadata",
        { model: canonicalModel },
      );
    }

    return capabilities;
  }

  private resolveCanonicalModel(model: string): string {
    return AI_CANONICAL_MODEL_BY_ID[model] ?? model;
  }
}
