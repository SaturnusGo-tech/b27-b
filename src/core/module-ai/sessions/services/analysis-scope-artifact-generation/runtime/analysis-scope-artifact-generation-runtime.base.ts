import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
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
import type { AiOutboundAnonymizationAuditRecord } from "../../../../analysis/types/ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import { AnalysisScopeCheckpointsRepository } from "../../../repositories/analysis-scope-checkpoints/analysis-scope-checkpoints.repository";
export abstract class AnalysisScopeArtifactGenerationServiceRuntimeBase {
  protected abstract readonly config: AppConfigService;
  protected abstract readonly repository: AnalysisSessionsRepository;
  protected abstract readonly checkpoints: AnalysisScopeCheckpointsRepository;
  protected abstract readonly reviewGenerator: RequirementsReviewGeneratorService;
  protected abstract readonly testCasesGenerator: TestCasesGeneratorService;
  protected abstract readonly events: ProgressEventFactoryService;
  protected abstract readonly publisher: ProgressPublisherService;
  protected abstract readonly metrics: AppMetricsService;
  protected abstract readonly logger: StructuredLoggerService;
  abstract generate(
      sessionId: string,
      mode: AnalysisMode,
      modelSelection: AiModelSelection,
      plan: AnalysisScopePlan,
      context: SourceContext,
      promptContext: AnalysisTemplatePromptContext,
    ): Promise<AnalysisScopeGeneratedArtifacts>;
  protected abstract generateRequirementsReview(
      sessionId: string,
      mode: AnalysisMode,
      plan: AnalysisScopePlan,
      context: SourceContext,
      promptContext: AnalysisTemplatePromptContext,
      modelSelection: AiModelSelection,
    ): Promise<Readonly<{ artifact: RequirementsReviewArtifact | null; aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[] }>>;
  protected abstract generateTestCases(
      sessionId: string,
      mode: AnalysisMode,
      plan: AnalysisScopePlan,
      context: SourceContext,
      review: RequirementsReviewArtifact | null,
      promptContext: AnalysisTemplatePromptContext,
      modelSelection: AiModelSelection,
    ): Promise<Readonly<{ artifact: TestCasesArtifact | null; aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[] }>>;
  protected abstract enter(
      sessionId: string,
      stage: AnalysisStage,
      event: ReturnType<ProgressEventFactoryService["stageStarted"]>,
    ): Promise<void>;
  protected abstract secondsSince(startedAt: number): number;
}
