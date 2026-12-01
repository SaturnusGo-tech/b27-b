import { Injectable } from "@nestjs/common";

import { ExternalSourceError } from "../../../../../../shared/errors/exceptions/external-source/external-source.error";
import { AppMetricsService } from "../../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisContextAssemblerService } from "../../../../context/services/analysis-context-assembler/analysis-context-assembler.service";
import type {
  DocumentationBindingAcquisitionResult,
  DocumentationBindingAcquisitionWarning,
  NormalizedDocumentationBinding,
} from "../../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import { DocumentationBindingAcquisitionService } from "../../../../../../sub-modules/documentation/acquisition/services/documentation-binding-acquisition/documentation-binding-acquisition.service";
import { DocumentationAttachmentBindingService } from "../../../../../../sub-modules/documentation/acquisition/services/documentation-attachment-binding/documentation-attachment-binding.service";
import { ProgressEventFactoryService } from "../../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { TrackerGraphTraversalService } from "../../../../../module-tracker/acquisition/services/tracker-graph-traversal/tracker-graph-traversal.service";
import type { TrackerAcquisitionResult } from "../../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";
import { AnalysisSessionsRepository } from "../../../repositories/analysis-sessions/analysis-sessions.repository";
import type {
  AnalysisScopeAcquisitionResult,
  AnalysisScopePlan,
} from "../../../types/analysis-scope/analysis-scope.types";
import { AnalysisSessionStatus } from "../../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../../types/analysis-stage/analysis-stage";
import { AnalysisScopeSourceProgressService } from "../../analysis-scope-source-progress/analysis-scope-source-progress.service";
import { AnalysisScopeAcquisitionServiceTrackerBase } from "../tracker/analysis-scope-acquisition-tracker.base";

export abstract class AnalysisScopeAcquisitionServiceDocumentationBase extends AnalysisScopeAcquisitionServiceTrackerBase {
  protected async collectTracker(
      sessionId: string,
      plan: AnalysisScopePlan,
    ): Promise<TrackerAcquisitionResult> {
      const startedAt = Date.now();
  
      try {
        await this.enter(
          sessionId,
          AnalysisStage.TrackerAcquisition,
          this.events.trackerAcquisitionStarted(plan),
        );
  
        const tracker = await this.tracker.collect([plan.root], (event) =>
          this.sourceProgress.publishTraversalProgress(sessionId, plan, event),
        );
  
        if (tracker.tasks.length === 0) {
          throw new ExternalSourceError(
            "TRACKER_SCOPE_CONTEXT_EMPTY",
            `Tracker task ${plan.root.key} could not be read for the isolated analysis scope`,
          );
        }
  
        await this.publisher.publish(
          sessionId,
          this.events.trackerAcquisitionCompleted(plan),
        );
  
        this.logger.info("Analysis Tracker acquisition completed", {
          module: "core/module-ai/sessions",
          operation: "tracker_acquisition",
          sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          tasksCount: tracker.tasks.length,
          missedTasksCount: tracker.missedTasks.length,
          warningsCount: tracker.warnings.length,
          discoveredTaskKeysCount: tracker.discoveredTaskKeys.length,
          taskSummaries: tracker.tasks.map((task) => ({
            key: task.key,
            sourceId: task.sourceId,
            titleChars: task.title.length,
            descriptionChars: task.description.length,
            commentsCount: task.comments.length,
            commentTextChars: this.sum(
              task.comments.map((comment) => comment.text.length),
            ),
            historySignalsCount: task.historySignals.length,
            linksCount: task.links.length,
            attachmentsCount: task.attachments.length,
            status: task.status,
            issueType: task.issueType,
          })),
          missedTasks: tracker.missedTasks,
          warningCodes: tracker.warnings.map((warning) => warning.code),
        });
  
        return tracker;
      } finally {
        this.metrics.observedStage(
          AnalysisStage.TrackerAcquisition,
          this.secondsSince(startedAt),
        );
      }
    }
}
