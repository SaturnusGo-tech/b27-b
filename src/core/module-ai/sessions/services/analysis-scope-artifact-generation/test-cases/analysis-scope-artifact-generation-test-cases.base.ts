import { Injectable } from "@nestjs/common";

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
import type { TestCasesTmsKnowledgeProfile } from "../../../../analysis/types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";
import type { TestCasesGenerationResult } from "../../../../analysis/types/test-cases/test-cases.types";
import { AnalysisScopeArtifactGenerationServiceReviewBase } from "../review/analysis-scope-artifact-generation-review.base";

export abstract class AnalysisScopeArtifactGenerationServiceTestCasesBase extends AnalysisScopeArtifactGenerationServiceReviewBase {
  protected async generateTestCases(
      sessionId: string,
      mode: AnalysisMode,
      plan: AnalysisScopePlan,
      context: SourceContext,
      review: RequirementsReviewArtifact | null,
      promptContext: AnalysisTemplatePromptContext,
      modelSelection: AiModelSelection,
    ) {
      if (mode === AnalysisMode.RequirementsReview) {
        return { artifact: null, aiOutboundAuditTrail: [] };
      }
  
      const startedAt = Date.now();
  
      try {
        await this.enter(
          sessionId,
          AnalysisStage.TestCasesGeneration,
          this.events.testCasesGenerationStarted(plan),
        );
  
        this.logger.info("Test cases generation starting", {
          module: "core/module-ai/sessions",
          operation: "test_cases_generation",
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
          hasRequirementsReview: review !== null,
          warningCodes: context.warnings.map((warning) => warning.code),
        });

        const tmsKnowledgeProfile = await this.prepareTmsKnowledgeProfile(
          sessionId,
          plan,
          context,
          review,
        );
  
        const orchestrationRuntime = this.buildOrchestrationRuntime<TestCasesGenerationResult>(
          sessionId,
          plan,
          context,
          "test_cases",
        );
        await this.publishLargeEpicPreflightIfNeeded(
          sessionId,
          plan,
          context,
          AnalysisStage.TestCasesGeneration,
          "test_cases",
          orchestrationRuntime,
        );

        const artifact = await this.testCasesGenerator.generateWithAudit(
          context,
          review,
          promptContext,
          modelSelection,
          tmsKnowledgeProfile,
          orchestrationRuntime,
        );
  
        await this.publisher.publish(
          sessionId,
          this.events.testCasesGenerationCompleted(plan),
        );
  
        return artifact;
      } finally {
        this.metrics.observedStage(
          AnalysisStage.TestCasesGeneration,
          this.secondsSince(startedAt),
        );
      }
    }
  private async prepareTmsKnowledgeProfile(
      sessionId: string,
      plan: AnalysisScopePlan,
      context: SourceContext,
      review: RequirementsReviewArtifact | null,
    ): Promise<TestCasesTmsKnowledgeProfile | null> {
      await this.publisher.publish(
        sessionId,
        this.events.agentStepStarted(
          AnalysisStage.TestCasesGeneration,
          {
            ...this.tmsKnowledgePayload(plan),
            title: "Подбор QA-эталонов из TMS",
            summary:
              "SOVA ищет похожие реальные тест-кейсы в mobile/CRM проектах и собирает профиль написания новых кейсов.",
          },
        ),
      );

      const profile = await this.testCasesGenerator.prepareTmsKnowledgeProfile(
        context,
        review,
      );

      await this.publisher.publish(
        sessionId,
        this.events.agentStepCompleted(
          AnalysisStage.TestCasesGeneration,
          {
            ...this.tmsKnowledgePayload(plan),
            title: profile
              ? "QA-профиль тест-кейсов собран"
              : "QA-эталоны TMS не найдены",
            summary: profile
              ? `SOVA нашла ${profile.matchedExamplesCount} похожих TMS-кейсов и использует их как read-only senior QA style.`
              : "SOVA продолжит генерацию по исходному контексту без TMS-профиля.",
            matchedExamplesCount: profile?.matchedExamplesCount ?? 0,
            fetchedCasesCount: profile?.fetchedCasesCount ?? 0,
            productSignals: profile?.productSignals.slice(0, 12) ?? [],
            sourceLabels:
              profile?.sources.map((source) => source.label).slice(0, 8) ?? [],
          },
        ),
      );

      return profile;
    }
  private tmsKnowledgePayload(plan: AnalysisScopePlan) {
      return {
        scopeId: plan.scopeId,
        scopeIndex: plan.scopeIndex,
        scopesTotal: plan.scopesTotal,
        trackerKey: plan.root.key,
        trackerReference: plan.root.input,
        rootKey: plan.root.key,
        toolName: "tms_test_cases_knowledge_profile",
        toolProvider: "sova_internal",
        toolCapability: "tms",
        actionKind: "read",
        safetyLevel: "safe",
        workflowNodeId: "knowledge-tms-profile",
      } as const;
    }
  protected async enter(
      sessionId: string,
      stage: AnalysisStage,
      event: ReturnType<ProgressEventFactoryService["stageStarted"]>,
    ): Promise<void> {
      await this.repository.moveToStage(
        sessionId,
        AnalysisSessionStatus.Running,
        stage,
      );
      await this.publisher.publish(sessionId, event);
    }
  protected secondsSince(startedAt: number): number {
      return Math.max((Date.now() - startedAt) / 1000, 0);
    }
}
