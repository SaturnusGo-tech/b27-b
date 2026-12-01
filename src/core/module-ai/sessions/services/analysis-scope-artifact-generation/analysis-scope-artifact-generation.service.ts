import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { RequirementsReviewGeneratorService } from "../../../analysis/services/requirements-review-generator/requirements-review-generator.service";
import { TestCasesGeneratorService } from "../../../analysis/services/test-cases-generator/test-cases-generator.service";
import type { AnalysisTemplatePromptContext } from "../../../templates/types/analysis-template-topology/analysis-template-topology.types";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { AnalysisSessionsRepository } from "../../repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisScopeCheckpointsRepository } from "../../repositories/analysis-scope-checkpoints/analysis-scope-checkpoints.repository";
import { AnalysisMode } from "../../types/analysis-mode/analysis-mode";
import type {
  AnalysisScopeGeneratedArtifacts,
  AnalysisScopePlan,
} from "../../types/analysis-scope/analysis-scope.types";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../types/analysis-stage/analysis-stage";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { RequirementsReviewArtifact } from "../../../analysis/types/requirements-review/requirements-review.types";
import type { AiModelSelection } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";
import { AnalysisScopeArtifactGenerationServiceTestCasesBase } from "./test-cases/analysis-scope-artifact-generation-test-cases.base";

@Injectable()
export class AnalysisScopeArtifactGenerationService extends AnalysisScopeArtifactGenerationServiceTestCasesBase {
  public constructor(
      protected readonly config: AppConfigService,
      protected readonly repository: AnalysisSessionsRepository,
      protected readonly checkpoints: AnalysisScopeCheckpointsRepository,
      protected readonly reviewGenerator: RequirementsReviewGeneratorService,
      protected readonly testCasesGenerator: TestCasesGeneratorService,
      protected readonly events: ProgressEventFactoryService,
      protected readonly publisher: ProgressPublisherService,
      protected readonly metrics: AppMetricsService,
      protected readonly logger: StructuredLoggerService,
    ) {
      super();
    }
}
