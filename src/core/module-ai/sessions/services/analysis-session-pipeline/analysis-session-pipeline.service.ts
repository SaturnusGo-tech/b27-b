import { Injectable } from "@nestjs/common";

import { PipelineExecutionError } from "../../../../../shared/errors/exceptions/pipeline-execution/pipeline-execution.error";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type { AnalysisScopeExecutionResult } from "../../types/analysis-scope/analysis-scope.types";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../types/analysis-stage/analysis-stage";
import { AnalysisScopeRunsRepository } from "../../repositories/analysis-scope-runs/analysis-scope-runs.repository";
import { AnalysisSessionsRepository } from "../../repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisResultComposerService } from "../analysis-result-composer/analysis-result-composer.service";
import { AnalysisSessionArtifactMetricsService } from "../analysis-session-artifact-metrics/analysis-session-artifact-metrics.service";
import { AnalysisSessionPublicationWarningsService } from "../analysis-session-publication-warnings/analysis-session-publication-warnings.service";
import { AnalysisSessionWarningComposerService } from "../analysis-session-warning-composer/analysis-session-warning-composer.service";
import { AnalysisScopeExecutorService } from "../analysis-scope-executor/analysis-scope-executor.service";
import { AnalysisScopePreparationService } from "../analysis-scope-preparation/analysis-scope-preparation.service";
import { AnalysisContextCollectionComposerService } from "../../../context/services/analysis-context-collection-composer/analysis-context-collection-composer.service";
import { AnalysisTemplateResolverService } from "../../../templates/services/analysis-template-resolver/analysis-template-resolver.service";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { EditableTestCasesService } from "../../../../module-test-management/test-cases-editing/services/editable-test-cases/editable-test-cases.service";
import { AnalysisSessionPipelineServiceContextBase } from "./context/analysis-session-pipeline-context.base";

@Injectable()
export class AnalysisSessionPipelineService extends AnalysisSessionPipelineServiceContextBase {
  public constructor(
      protected readonly database: PostgresDatabaseService,
      protected readonly repository: AnalysisSessionsRepository,
      protected readonly scopePreparation: AnalysisScopePreparationService,
      protected readonly templates: AnalysisTemplateResolverService,
      protected readonly scopeExecutor: AnalysisScopeExecutorService,
      protected readonly contextCollection: AnalysisContextCollectionComposerService,
      protected readonly resultComposer: AnalysisResultComposerService,
      protected readonly warningComposer: AnalysisSessionWarningComposerService,
      protected readonly artifactMetrics: AnalysisSessionArtifactMetricsService,
      protected readonly editableTestCases: EditableTestCasesService,
      protected readonly publicationWarnings: AnalysisSessionPublicationWarningsService,
      protected readonly scopeRuns: AnalysisScopeRunsRepository,
      protected readonly events: ProgressEventFactoryService,
      protected readonly publisher: ProgressPublisherService,
      protected readonly metrics: AppMetricsService,
    ) {
      super();
    }
}
