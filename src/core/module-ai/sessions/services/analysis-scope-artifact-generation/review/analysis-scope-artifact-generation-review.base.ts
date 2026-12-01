import { Injectable } from "@nestjs/common";

import { AppMetricsService } from "../../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import {
  RequirementsReviewGeneratorService,
  type RequirementsReviewQaFocusProgressEvent,
} from "../../../../analysis/services/requirements-review-generator/requirements-review-generator.service";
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
import type {
  RequirementsReviewArtifact,
  RequirementsReviewGenerationResult,
} from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { AiModelSelection } from "../../../../analysis/types/ai-model-selection/ai-model-selection.types";
import { AnalysisScopeArtifactGenerationServiceGenerationBase } from "../generation/analysis-scope-artifact-generation-generation.base";

export abstract class AnalysisScopeArtifactGenerationServiceReviewBase extends AnalysisScopeArtifactGenerationServiceGenerationBase {
  protected async generateRequirementsReview(
      sessionId: string,
      mode: AnalysisMode,
      plan: AnalysisScopePlan,
      context: SourceContext,
      promptContext: AnalysisTemplatePromptContext,
      modelSelection: AiModelSelection,
    ) {
      if (mode === AnalysisMode.TestCasesOnly) {
        return { artifact: null, aiOutboundAuditTrail: [] };
      }
  
      const startedAt = Date.now();
  
      try {
        await this.enter(
          sessionId,
          AnalysisStage.RequirementsReview,
          this.events.requirementsReviewStarted(plan),
        );
  
        this.logger.info("Requirements review generation starting", {
          module: "core/module-ai/sessions",
          operation: "requirements_review_generation",
          sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          mode,
          modelExecutionMode: modelSelection.mode,
          selectedModelId: modelSelection.modelId,
          templateCode: promptContext.template.code,
          language: promptContext.language,
          trackerTasksCount: context.trackerTasks.length,
          documentationBindingsCount: context.documentationBindings.length,
          evidenceSegmentsCount: context.evidenceSegments.length,
          aiContextChars: context.aiContextText.length,
          warningCodes: context.warnings.map((warning) => warning.code),
        });
  
        const orchestrationRuntime = this.buildOrchestrationRuntime<RequirementsReviewGenerationResult>(
          sessionId,
          plan,
          context,
          "requirements_review",
        );
        await this.publishLargeEpicPreflightIfNeeded(
          sessionId,
          plan,
          context,
          AnalysisStage.RequirementsReview,
          "requirements_review",
          orchestrationRuntime,
        );

        const artifact = await this.reviewGenerator.generateWithAudit(
          context,
          promptContext,
          modelSelection,
          orchestrationRuntime,
          (event) => this.publishQaFocusProgress(sessionId, plan, event),
        );
  
        await this.publisher.publish(
          sessionId,
          this.events.requirementsReviewCompleted(plan),
        );
  
        return artifact;
      } finally {
        this.metrics.observedStage(
          AnalysisStage.RequirementsReview,
          this.secondsSince(startedAt),
        );
      }
    }

  private async publishQaFocusProgress(
    sessionId: string,
    plan: AnalysisScopePlan,
    event: RequirementsReviewQaFocusProgressEvent,
  ): Promise<void> {
    const payload = {
      scopeId: plan.scopeId,
      scopeIndex: plan.scopeIndex,
      scopesTotal: plan.scopesTotal,
      trackerKey: plan.root.key,
      trackerReference: plan.root.input,
      rootKey: plan.root.key,
      toolName: "requirements_review_top_issues",
      toolProvider: "sova_internal",
      toolCapability: "ai_judge",
      actionKind: "rank",
      safetyLevel: "safe",
      workflowNodeId: "review-top-issues-llm",
      acceptedItemsCount: event.acceptedItemsCount,
      focusItemsCount: event.focusItemsCount ?? null,
      selectionMode: event.selectionMode ?? null,
      reason: event.reason ?? null,
    } as const;

    if (event.status === "started") {
      await this.publisher.publish(
        sessionId,
        this.events.agentStepStarted(AnalysisStage.RequirementsReview, {
          ...payload,
          title: "Отбор главного из review",
          summary:
            `SOVA передаёт ${event.acceptedItemsCount} принятых замечаний и вопросов ` +
            "в отдельный LLM-judge, чтобы выбрать главное для QA/PM без пересказа всего списка.",
        }),
      );
      return;
    }

    const focusItemsCount = event.focusItemsCount ?? 0;
    await this.publisher.publish(
      sessionId,
      this.events.agentStepCompleted(AnalysisStage.RequirementsReview, {
        ...payload,
        title:
          focusItemsCount > 0
            ? "Главное отобрано"
            : "Отбор главного завершён без отдельного списка",
        summary:
          focusItemsCount > 0
            ? `SOVA выбрала ${focusItemsCount} top issues. Полный review сохранён без изменений, это только навигационный слой поверх него.`
            : "SOVA не получила валидный top-issue слой от LLM и оставит полный review основным источником правды.",
      }),
    );
  }
}
