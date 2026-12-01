import { Injectable } from "@nestjs/common";

import type { ProgressPayload } from "../../../../../../sub-modules/progress/events/types/progress-event/progress-event.types";
import { AppMetricsService } from "../../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { RequirementsReviewGeneratorService } from "../../../../analysis/services/requirements-review-generator/requirements-review-generator.service";
import { TestCasesGeneratorService } from "../../../../analysis/services/test-cases-generator/test-cases-generator.service";
import type { AnalysisTemplatePromptContext } from "../../../../templates/types/analysis-template-topology/analysis-template-topology.types";
import { ProgressEventFactoryService } from "../../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { AnalysisSessionsRepository } from "../../../repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisMode } from "../../../types/analysis-mode/analysis-mode";
import type {
  AnalysisScopeGeneratedArtifacts,
  AnalysisScopePlan,
} from "../../../types/analysis-scope/analysis-scope.types";
import { AnalysisSessionStatus } from "../../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../../types/analysis-stage/analysis-stage";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { AiModelSelection } from "../../../../analysis/types/ai-model-selection/ai-model-selection.types";
import {
  ANALYSIS_ARTIFACT_REQUIREMENTS_REVIEW_CHECKPOINT,
  ANALYSIS_ARTIFACT_TEST_CASES_CHECKPOINT,
} from "../../../types/analysis-scope-checkpoint/analysis-scope-checkpoint.types";
import type { AiOutboundAnonymizationAuditRecord } from "../../../../analysis/types/ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type {
  AiArtifactOrchestrationRuntime,
  AiArtifactStreamKind,
  AiChunkCheckpointEntry,
  AiLargeEpicExecutionPolicy,
} from "../../../../analysis/types/ai-orchestration/ai-orchestration.types";
import type { AnalysisScopeAiChunkCheckpointPayload } from "../../../types/analysis-scope-checkpoint/analysis-scope-checkpoint.types";
import { AnalysisScopeArtifactGenerationServiceRuntimeBase } from "../runtime/analysis-scope-artifact-generation-runtime.base";

export abstract class AnalysisScopeArtifactGenerationServiceGenerationBase extends AnalysisScopeArtifactGenerationServiceRuntimeBase {
  async generate(
      sessionId: string,
      mode: AnalysisMode,
      modelSelection: AiModelSelection,
      plan: AnalysisScopePlan,
      context: SourceContext,
      promptContext: AnalysisTemplatePromptContext,
    ): Promise<AnalysisScopeGeneratedArtifacts> {
    const requirementsReview = await this.restoreOrGenerateRequirementsReview(
      sessionId,
      mode,
      plan,
      context,
      promptContext,
      modelSelection,
    );

    await this.publishStagedArtifactBoundaryIfNeeded(
      sessionId,
      mode,
      plan,
      context,
      requirementsReview.artifact,
    );

    const testCases = await this.restoreOrGenerateTestCases(
      sessionId,
      mode,
      plan,
      context,
      requirementsReview.artifact,
      promptContext,
      modelSelection,
    );

    return {
      requirementsReview: requirementsReview.artifact,
      testCases: testCases.artifact,
      documentation: null,
      aiOutboundAuditTrail: [
        ...requirementsReview.aiOutboundAuditTrail,
        ...testCases.aiOutboundAuditTrail,
      ],
    };
  }

  private async restoreOrGenerateRequirementsReview(
    sessionId: string,
    mode: AnalysisMode,
    plan: AnalysisScopePlan,
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
  ): Promise<Readonly<{
    artifact: RequirementsReviewArtifact | null;
    aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
  }>> {
    const checkpoint = await this.checkpoints.findOne(
      sessionId,
      plan.scopeId,
      ANALYSIS_ARTIFACT_REQUIREMENTS_REVIEW_CHECKPOINT,
    );
    if (checkpoint) {
      return {
        artifact: checkpoint.payload.requirementsReviewArtifact ?? null,
        aiOutboundAuditTrail:
          checkpoint.payload.requirementsReviewAuditTrail ?? [],
      };
    }

    const generated = await this.generateRequirementsReview(
      sessionId,
      mode,
      plan,
      context,
      promptContext,
      modelSelection,
    );
    await this.checkpoints.saveCompleted({
      sessionId,
      scopeId: plan.scopeId,
      checkpointKey: ANALYSIS_ARTIFACT_REQUIREMENTS_REVIEW_CHECKPOINT,
      payload: {
        requirementsReviewArtifact: generated.artifact,
        requirementsReviewAuditTrail: generated.aiOutboundAuditTrail,
      },
    });
    return generated;
  }

  private async restoreOrGenerateTestCases(
    sessionId: string,
    mode: AnalysisMode,
    plan: AnalysisScopePlan,
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
  ): Promise<Readonly<{
    artifact: TestCasesArtifact | null;
    aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
  }>> {
    const checkpoint = await this.checkpoints.findOne(
      sessionId,
      plan.scopeId,
      ANALYSIS_ARTIFACT_TEST_CASES_CHECKPOINT,
    );
    if (checkpoint) {
      const artifact = checkpoint.payload.testCasesArtifact ?? null;
      const requiresTestCases = mode !== AnalysisMode.RequirementsReview;
      if (!requiresTestCases || (artifact?.cases.length ?? 0) > 0) {
        return {
          artifact,
          aiOutboundAuditTrail: checkpoint.payload.testCasesAuditTrail ?? [],
        };
      }

      this.logger.warn("Ignoring empty test cases artifact checkpoint", {
        module: "core/module-ai/sessions",
        operation: "analysis_artifact_checkpoint_restore",
        sessionId,
        scopeId: plan.scopeId,
        rootKey: plan.root.key,
        checkpointKey: ANALYSIS_ARTIFACT_TEST_CASES_CHECKPOINT,
      });
    }

    const generated = await this.generateTestCases(
      sessionId,
      mode,
      plan,
      context,
      review,
      promptContext,
      modelSelection,
    );
    await this.checkpoints.saveCompleted({
      sessionId,
      scopeId: plan.scopeId,
      checkpointKey: ANALYSIS_ARTIFACT_TEST_CASES_CHECKPOINT,
      payload: {
        testCasesArtifact: generated.artifact,
        testCasesAuditTrail: generated.aiOutboundAuditTrail,
      },
    });
    return generated;
  }

  protected buildOrchestrationRuntime<TResult>(
    sessionId: string,
    plan: AnalysisScopePlan,
    context: SourceContext,
    streamKind: AiArtifactStreamKind,
  ): AiArtifactOrchestrationRuntime<TResult> | null {
    const policy = this.buildStagedExecutionPolicy(context, streamKind);
    if (!policy.enabled || policy.mode === "standard") {
      return null;
    }

    return {
      executionPolicy: policy,
      checkpoints: policy.checkpointingEnabled
        ? this.createChunkCheckpointStore<TResult>(sessionId, plan.scopeId, streamKind)
        : null,
    };
  }

  protected async publishLargeEpicPreflightIfNeeded(
    sessionId: string,
    plan: AnalysisScopePlan,
    context: SourceContext,
    stage: AnalysisStage,
    streamKind: AiArtifactStreamKind,
    runtime: Readonly<{ executionPolicy?: AiLargeEpicExecutionPolicy | null }> | null,
  ): Promise<void> {
    const policy = runtime?.executionPolicy;
    if (!policy?.enabled || policy.mode === "standard") return;

    const estimated = this.estimateLargeEpicBudget(context, policy);
    const isLargeEpic = policy.mode === "large_epic";
    const streamLabel = this.streamHumanLabel(streamKind);
    const triggerLabel = this.triggerHumanLabel(policy.trigger);
    await this.publisher.publish(
      sessionId,
      this.events.agentStepCompleted(stage, {
        scopeId: plan.scopeId,
        scopeIndex: plan.scopeIndex,
        scopesTotal: plan.scopesTotal,
        trackerKey: plan.root.key,
        trackerReference: plan.root.input,
        rootKey: plan.root.key,
        toolName: `${policy.mode}_${streamKind}_preflight`,
        toolProvider: "sova_internal",
        toolCapability: "ai_orchestration",
        actionKind: "plan",
        safetyLevel: "safe",
        workflowNodeId: `${streamKind}-staged-preflight`,
        title: isLargeEpic
          ? "План Large Epic волн подготовлен"
          : "План staged-волн подготовлен",
        summary:
          `SOVA разобьёт поток «${streamLabel}» на ${estimated.estimatedChunks} AI-волн: ` +
          `источников ${policy.sourceCount}, параллельность ${policy.globalConcurrency}, ` +
          `на модель ${policy.perModelConcurrency}, checkpoints ${policy.checkpointingEnabled ? "включены" : "выключены"}. ` +
          `Причина staged-режима: ${triggerLabel}.`,
        streamKind,
        stagedMode: policy.mode,
        sourceCount: policy.sourceCount,
        sourceThreshold: policy.sourceThreshold,
        streamThreshold: policy.streamThreshold,
        trigger: policy.trigger,
        estimatedChunks: estimated.estimatedChunks,
        estimatedAiCallsMin: estimated.estimatedAiCallsMin,
        estimatedAiCallsMax: estimated.estimatedAiCallsMax,
        promptChars: estimated.promptChars,
        maxChunkAttempts: policy.maxChunkAttempts,
        checkpointingEnabled: policy.checkpointingEnabled,
        resumeFailedChunks: policy.resumeFailedChunks,
        disableFallbackOnRateLimit: policy.disableFallbackOnRateLimit,
        pauseOnProviderQuotaExhaustion: policy.pauseOnProviderQuotaExhaustion,
      } satisfies ProgressPayload),
    );

    this.logger.info("Staged artifact stream preflight resolved", {
      module: "core/module-ai/sessions",
      operation: "staged_artifact_preflight",
      sessionId,
      scopeId: plan.scopeId,
      streamKind,
      stagedMode: policy.mode,
      ...estimated,
      sourceCount: policy.sourceCount,
      sourceThreshold: policy.sourceThreshold,
      streamThreshold: policy.streamThreshold,
      trigger: policy.trigger,
      globalConcurrency: policy.globalConcurrency,
      perModelConcurrency: policy.perModelConcurrency,
      maxChunkAttempts: policy.maxChunkAttempts,
      checkpointingEnabled: policy.checkpointingEnabled,
      resumeFailedChunks: policy.resumeFailedChunks,
    });
  }

  private buildStagedExecutionPolicy(
    context: SourceContext,
    streamKind: AiArtifactStreamKind,
  ): AiLargeEpicExecutionPolicy {
    const sourceCount = Math.max(
      context.sourceIndex.usedSourceIds.length,
      context.trackerTasks.length + context.documentationBindings.length,
    );
    const largeEpicConfig = this.config.ai.largeEpic;
    const streamThreshold = this.streamSourceThreshold(streamKind);
    const streamMaxContextChars = this.streamMaxContextChars(streamKind);
    const largeEpicEnabled =
      largeEpicConfig.enabled && sourceCount >= largeEpicConfig.sourceThreshold;
    const chunkedMediumEnabled =
      largeEpicConfig.enabled &&
      !largeEpicEnabled &&
      (sourceCount >= streamThreshold ||
        context.aiContextText.length >= streamMaxContextChars);
    const enabled = largeEpicEnabled || chunkedMediumEnabled;
    const trigger = largeEpicEnabled
      ? "large_epic"
      : sourceCount >= streamThreshold
        ? "source_count"
        : "context_chars";
    const mode = largeEpicEnabled
      ? "large_epic"
      : chunkedMediumEnabled
        ? "chunked_medium"
        : "standard";
    const standardParallelChunks = Math.max(
      1,
      this.config.ai.orchestration.maxParallelChunks,
    );

    return {
      mode,
      enabled,
      sourceCount,
      sourceThreshold: largeEpicConfig.sourceThreshold,
      streamThreshold,
      trigger,
      globalConcurrency: largeEpicEnabled
        ? largeEpicConfig.globalConcurrency
        : Math.min(2, standardParallelChunks),
      perModelConcurrency: largeEpicEnabled
        ? largeEpicConfig.perModelConcurrency
        : 1,
      maxChunkAttempts: largeEpicEnabled
        ? largeEpicConfig.maxChunkAttempts
        : Math.max(2, Math.min(3, largeEpicConfig.maxChunkAttempts + 1)),
      checkpointingEnabled: largeEpicConfig.enableCheckpoints,
      resumeFailedChunks: largeEpicConfig.resumeFailedChunks,
      disableFallbackOnRateLimit: largeEpicConfig.disableFallbackOnRateLimit,
      pauseOnProviderQuotaExhaustion: largeEpicConfig.pauseOnProviderQuotaExhaustion,
    };
  }

  private streamSourceThreshold(streamKind: AiArtifactStreamKind): number {
    if (streamKind === "test_cases") {
      return this.config.testCases.chunkMinSourceCount;
    }
    if (streamKind === "requirements_review") {
      return this.config.requirementsReview.chunkMinSourceCount;
    }
    return this.config.ai.largeEpic.sourceThreshold;
  }

  private streamMaxContextChars(streamKind: AiArtifactStreamKind): number {
    if (streamKind === "test_cases") {
      return this.config.testCases.chunkMaxSourceContextChars;
    }
    if (streamKind === "requirements_review") {
      return this.config.requirementsReview.chunkMaxSourceContextChars;
    }
    return this.config.ai.externalAcceptanceMaxPromptChars;
  }

  private streamHumanLabel(streamKind: AiArtifactStreamKind): string {
    if (streamKind === "requirements_review") return "ревью требований";
    if (streamKind === "test_cases") return "тест-кейсы";
    if (streamKind === "qa_summary_wiki") return "QA summary Wiki";
    if (streamKind === "business_documentation") return "документация";
    return "финальная проверка";
  }

  private triggerHumanLabel(trigger: AiLargeEpicExecutionPolicy["trigger"]): string {
    if (trigger === "large_epic") return "очень большой scope";
    if (trigger === "source_count") return "много связанных источников";
    return "слишком плотный текстовый контекст";
  }

  private async publishStagedArtifactBoundaryIfNeeded(
    sessionId: string,
    mode: AnalysisMode,
    plan: AnalysisScopePlan,
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
  ): Promise<void> {
    if (mode !== AnalysisMode.RequirementsReviewAndTestCases || review === null) {
      return;
    }

    const reviewPolicy = this.buildStagedExecutionPolicy(
      context,
      "requirements_review",
    );
    const testCasesPolicy = this.buildStagedExecutionPolicy(context, "test_cases");
    if (!reviewPolicy.enabled && !testCasesPolicy.enabled) return;

    const cooldownMs = this.config.ai.largeEpic.artifactCooldownMs;
    const payload = {
      scopeId: plan.scopeId,
      scopeIndex: plan.scopeIndex,
      scopesTotal: plan.scopesTotal,
      trackerKey: plan.root.key,
      trackerReference: plan.root.input,
      rootKey: plan.root.key,
      toolName: "staged_artifact_boundary",
      toolProvider: "sova_internal",
      toolCapability: "ai_orchestration",
      actionKind: "wait",
      safetyLevel: "safe",
      workflowNodeId: "staged-artifact-cooldown",
      title: cooldownMs > 0
        ? "SOVA делает паузу между AI-волнами"
        : "SOVA зафиксировала checkpoint между AI-волнами",
      summary: cooldownMs > 0
        ? `Review сохранён. SOVA подождёт ${cooldownMs} мс перед тест-кейсами, чтобы снизить риск rate-limit и продолжить с checkpoint.`
        : "Review сохранён в checkpoint. Если провайдер ограничит запросы на тест-кейсах, SOVA сможет продолжить без повторного review.",
      cooldownMs,
      reviewMode: reviewPolicy.mode,
      testCasesMode: testCasesPolicy.mode,
      checkpointingEnabled:
        reviewPolicy.checkpointingEnabled || testCasesPolicy.checkpointingEnabled,
    } satisfies ProgressPayload;

    await this.publisher.publish(
      sessionId,
      this.events.agentStepCompleted(AnalysisStage.RequirementsReview, payload),
    );

    this.logger.info("Staged artifact boundary checkpoint reached", {
      module: "core/module-ai/sessions",
      operation: "staged_artifact_boundary",
      sessionId,
      scopeId: plan.scopeId,
      rootKey: plan.root.key,
      cooldownMs,
      reviewMode: reviewPolicy.mode,
      testCasesMode: testCasesPolicy.mode,
      checkpointingEnabled: payload.checkpointingEnabled,
    });

    if (cooldownMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, cooldownMs));
    }
  }

  private estimateLargeEpicBudget(
    context: SourceContext,
    policy: AiLargeEpicExecutionPolicy,
  ): Readonly<{
    estimatedChunks: number;
    estimatedAiCallsMin: number;
    estimatedAiCallsMax: number;
    promptChars: number;
  }> {
    const effectiveChunkSize = Math.max(
      1,
      Math.min(
        this.config.requirementsReview.chunkMaxSources,
        this.config.testCases.chunkMaxSources,
      ),
    );
    const estimatedChunks = Math.max(1, Math.ceil(policy.sourceCount / effectiveChunkSize));
    return {
      estimatedChunks,
      estimatedAiCallsMin: estimatedChunks,
      estimatedAiCallsMax: estimatedChunks * Math.max(1, policy.maxChunkAttempts),
      promptChars: context.aiContextText.length,
    };
  }

  private createChunkCheckpointStore<TResult>(
    sessionId: string,
    scopeId: string,
    streamKind: AiArtifactStreamKind,
  ): NonNullable<AiArtifactOrchestrationRuntime<TResult>["checkpoints"]> {
    const prefix = this.chunkCheckpointPrefix(streamKind);
    return {
      loadCompleted: async () => {
        const checkpoints = await this.checkpoints.findScope(sessionId, scopeId);
        return [...checkpoints.values()]
          .filter((checkpoint) => checkpoint.checkpointKey.startsWith(prefix))
          .map((checkpoint) => checkpoint.payload.aiChunkCheckpoint)
          .filter((payload): payload is AnalysisScopeAiChunkCheckpointPayload =>
            Boolean(payload && payload.streamKind === streamKind),
          )
          .map((payload) => this.mapChunkCheckpointPayload<TResult>(payload));
      },
      saveCompleted: async (entry) => {
        await this.checkpoints.saveCompleted({
          sessionId,
          scopeId,
          checkpointKey: `${prefix}:${entry.chunkId}`,
          payload: {
            aiChunkCheckpoint: {
              streamKind,
              chunkId: entry.chunkId,
              fingerprint: entry.fingerprint,
              manifest: entry.manifest,
              result: entry.result,
              savedAt: entry.savedAt,
            },
          },
        });
      },
    };
  }

  private mapChunkCheckpointPayload<TResult>(
    payload: AnalysisScopeAiChunkCheckpointPayload,
  ): AiChunkCheckpointEntry<TResult> {
    return {
      chunkId: payload.chunkId,
      fingerprint: payload.fingerprint,
      manifest: payload.manifest,
      result: payload.result as TResult,
      savedAt: payload.savedAt,
    };
  }

  private chunkCheckpointPrefix(streamKind: AiArtifactStreamKind): string {
    return `analysis_artifact_chunk:${streamKind}`;
  }
}
