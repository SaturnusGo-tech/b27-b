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
import { AnalysisSessionPipelineServiceRuntimeBase } from "../runtime/analysis-session-pipeline-runtime.base";

export abstract class AnalysisSessionPipelineServiceExecutionBase extends AnalysisSessionPipelineServiceRuntimeBase {
  async execute(sessionId: string): Promise<void> {
      const session = await this.repository.findBySessionId(sessionId);
      if (!session) {
        throw new PipelineExecutionError(
          "ANALYSIS_SESSION_NOT_FOUND_FOR_EXECUTION",
          "Analysis session does not exist and cannot be executed",
          { sessionId },
        );
      }
      if (session.status !== AnalysisSessionStatus.Created) {
        return;
      }
  
      await this.stopIfCancelled(sessionId);
      await this.enter(
        sessionId,
        AnalysisStage.RequestValidated,
        this.events.requestValidationStarted(),
      );
      await this.publisher.publish(
        sessionId,
        this.events.requestValidationCompleted(),
      );
      await this.enter(
        sessionId,
        AnalysisStage.ReferencesNormalized,
        this.events.referencesNormalizationStarted(),
      );
  
      const plans = this.scopePreparation.prepare(session.request);
      const template = this.templates.resolveStored(
        session.request.template,
        session.mode,
      );
  
      for (const plan of plans) {
        await this.publisher.publish(
          sessionId,
          this.events.analysisScopePlanned(plan),
        );
      }
      await this.publisher.publish(
        sessionId,
        this.events.referencesNormalizationCompleted(),
      );
  
      const executions: AnalysisScopeExecutionResult[] = [];
      for (const plan of plans) {
        await this.stopIfCancelled(sessionId);
        executions.push(
          await this.scopeExecutor.execute(
            session,
            {
              mode: session.mode,
              modelSelection: session.request.modelSelection,
              language: session.request.language,
              template,
            },
            plan,
          ),
        );
        await this.stopIfCancelled(sessionId);
        await this.persistPartialContext(sessionId, executions);
      }
  
      await this.stopIfCancelled(sessionId);
      const outputValidationStartedAt = Date.now();
      await this.enter(
        sessionId,
        AnalysisStage.OutputValidation,
        this.events.outputValidationStarted(),
      );
      const result = this.resultComposer.compose(session.mode, executions);
      await this.publisher.publish(
        sessionId,
        this.events.outputValidationCompleted(),
      );
      this.metrics.observedStage(
        AnalysisStage.OutputValidation,
        this.secondsSince(outputValidationStartedAt),
      );
  
      const persistenceStartedAt = Date.now();
      await this.enter(
        sessionId,
        AnalysisStage.Persistence,
        this.events.resultPersistenceStarted(),
      );
  
      const warnings = [
        ...this.warningComposer.compose(executions),
        ...(await this.publicationWarnings.publish(session, result.scopes)),
      ];
  
      await this.database.transaction(async () => {
        if (result.testCases) {
          await this.editableTestCases.seedFromGeneratedArtifact(
            sessionId,
            result.testCases,
          );
        }
        await this.repository.complete(
          sessionId,
          AnalysisSessionStatus.Completed,
          result,
          warnings,
        );
        await this.publisher.publish(
          sessionId,
          this.events.resultPersistenceCompleted(),
        );
        await this.publisher.publish(
          sessionId,
          this.events.sessionCompleted(warnings.length),
        );
        await this.scopeRuns.releaseActiveReservations(sessionId);
      });
  
      this.metrics.observedStage(AnalysisStage.Persistence, this.secondsSince(persistenceStartedAt));
      this.metrics.producedArtifacts(this.artifactMetrics.summarize(result));
    }
}
