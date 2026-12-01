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
import { AnalysisSessionPipelineServiceExecutionBase } from "../execution/analysis-session-pipeline-execution.base";

export abstract class AnalysisSessionPipelineServiceContextBase extends AnalysisSessionPipelineServiceExecutionBase {
  protected async persistPartialContext(
      sessionId: string,
      executions: readonly AnalysisScopeExecutionResult[],
    ): Promise<void> {
      const collection = this.contextCollection.compose(
        executions.map((execution) => execution.contextSnapshot),
      );
      await this.repository.storeSourceContext(
        sessionId,
        collection,
        this.warningComposer.compose(executions),
      );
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
  protected async stopIfCancelled(sessionId: string): Promise<void> {
      const session = await this.repository.findBySessionId(sessionId);
      if (session?.status !== AnalysisSessionStatus.Cancelled) return;
  
      throw new PipelineExecutionError(
        "ANALYSIS_CANCELLED_BY_USER",
        "Analysis was cancelled by user request",
        { sessionId },
      );
    }
  protected secondsSince(startedAt: number): number {
      return Math.max((Date.now() - startedAt) / 1000, 0);
    }
}
