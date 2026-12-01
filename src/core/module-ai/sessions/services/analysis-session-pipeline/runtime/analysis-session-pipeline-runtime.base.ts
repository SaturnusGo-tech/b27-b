import { Injectable } from "@nestjs/common";

import { PipelineExecutionError } from "../../../../../../shared/errors/exceptions/pipeline-execution/pipeline-execution.error";
import { AppMetricsService } from "../../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { PostgresDatabaseService } from "../../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type { AnalysisScopeExecutionResult } from "../../../types/analysis-scope/analysis-scope.types";
import { AnalysisSessionStatus } from "../../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../../types/analysis-stage/analysis-stage";
import { AnalysisScopeRunsRepository } from "../../../repositories/analysis-scope-runs/analysis-scope-runs.repository";
import { AnalysisSessionsRepository } from "../../../repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisResultComposerService } from "../../analysis-result-composer/analysis-result-composer.service";
import { AnalysisSessionArtifactMetricsService } from "../../analysis-session-artifact-metrics/analysis-session-artifact-metrics.service";
import { AnalysisSessionPublicationWarningsService } from "../../analysis-session-publication-warnings/analysis-session-publication-warnings.service";
import { AnalysisSessionWarningComposerService } from "../../analysis-session-warning-composer/analysis-session-warning-composer.service";
import { AnalysisScopeExecutorService } from "../../analysis-scope-executor/analysis-scope-executor.service";
import { AnalysisScopePreparationService } from "../../analysis-scope-preparation/analysis-scope-preparation.service";
import { AnalysisContextCollectionComposerService } from "../../../../context/services/analysis-context-collection-composer/analysis-context-collection-composer.service";
import { AnalysisTemplateResolverService } from "../../../../templates/services/analysis-template-resolver/analysis-template-resolver.service";
import { ProgressEventFactoryService } from "../../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { EditableTestCasesService } from "../../../../../module-test-management/test-cases-editing/services/editable-test-cases/editable-test-cases.service";
export abstract class AnalysisSessionPipelineServiceRuntimeBase {
  protected abstract readonly database: PostgresDatabaseService;
  protected abstract readonly repository: AnalysisSessionsRepository;
  protected abstract readonly scopePreparation: AnalysisScopePreparationService;
  protected abstract readonly templates: AnalysisTemplateResolverService;
  protected abstract readonly scopeExecutor: AnalysisScopeExecutorService;
  protected abstract readonly contextCollection: AnalysisContextCollectionComposerService;
  protected abstract readonly resultComposer: AnalysisResultComposerService;
  protected abstract readonly warningComposer: AnalysisSessionWarningComposerService;
  protected abstract readonly artifactMetrics: AnalysisSessionArtifactMetricsService;
  protected abstract readonly editableTestCases: EditableTestCasesService;
  protected abstract readonly publicationWarnings: AnalysisSessionPublicationWarningsService;
  protected abstract readonly scopeRuns: AnalysisScopeRunsRepository;
  protected abstract readonly events: ProgressEventFactoryService;
  protected abstract readonly publisher: ProgressPublisherService;
  protected abstract readonly metrics: AppMetricsService;
  abstract execute(sessionId: string): Promise<void>;
  protected abstract persistPartialContext(
      sessionId: string,
      executions: readonly AnalysisScopeExecutionResult[],
    ): Promise<void>;
  protected abstract enter(
      sessionId: string,
      stage: AnalysisStage,
      event: ReturnType<ProgressEventFactoryService["stageStarted"]>,
    ): Promise<void>;
  protected abstract stopIfCancelled(sessionId: string): Promise<void>;
  protected abstract secondsSince(startedAt: number): number;
}
