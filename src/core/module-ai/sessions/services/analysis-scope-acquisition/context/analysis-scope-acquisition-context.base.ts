import { Injectable } from "@nestjs/common";

import { ExternalSourceError } from "../../../../../../shared/errors/exceptions/external-source/external-source.error";
import { AppMetricsService } from "../../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisContextAssemblerService } from "../../../../context/services/analysis-context-assembler/analysis-context-assembler.service";
import type {
  BoundDocumentationSource,
  DocumentationBindingAcquisitionResult,
  DocumentationBindingAcquisitionWarning,
  NormalizedDocumentationBinding,
} from "../../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type { DocumentationLinkTextSource } from "../../../../../../sub-modules/documentation/acquisition/types/documentation-link/documentation-link.types";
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
import { AnalysisScopeAcquisitionServiceDocumentationBase } from "../documentation/analysis-scope-acquisition-documentation.base";

export abstract class AnalysisScopeAcquisitionServiceContextBase extends AnalysisScopeAcquisitionServiceDocumentationBase {
  protected async collectDocumentation(
      sessionId: string,
      plan: AnalysisScopePlan,
      tracker: TrackerAcquisitionResult,
    ): Promise<DocumentationBindingAcquisitionResult> {
      const explicitDocumentationBindings = plan.documentationBindings;
      const trackerAttachmentBindings = this.attachmentBindings.fromTrackerTasks(tracker.tasks);
      const documentationBindings = this.mergeDocumentationBindings([
        ...explicitDocumentationBindings,
        ...trackerAttachmentBindings,
      ]);
  
      if (
        documentationBindings.length === 0 &&
        !this.documentationLinkDiscovery.isEnabled()
      ) {
        this.logger.info("Analysis documentation acquisition skipped", {
          module: "core/module-ai/sessions",
          operation: "documentation_acquisition",
          sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          reason: "no_documentation_bindings_or_attachments",
        });
        return { collected: [], warnings: [] };
      }
  
      const startedAt = Date.now();
  
      try {
        await this.enter(
          sessionId,
          AnalysisStage.DocumentationAcquisition,
          this.events.documentationAcquisitionStarted(plan),
        );
  
        const primaryDocumentation =
          documentationBindings.length > 0
            ? await this.documentationAcquisition.collect(
                documentationBindings,
                (event) =>
                  this.sourceProgress.publishDocumentationProgress(sessionId, plan, event),
              )
            : { collected: [], warnings: [] };

        const followUpDiscovery =
          this.documentationLinkDiscovery.discoverFollowUpBindings({
            sources: this.documentationLinkSources(tracker, primaryDocumentation.collected),
            existingBindings: documentationBindings,
          });

        for (const decision of followUpDiscovery.decisions) {
          if (decision.selected && decision.sourceId) {
            await this.sourceProgress.publishDocumentationProgress(sessionId, plan, {
              type: "documentation_link_selected",
              sourceId: decision.sourceId,
              trackerKey: decision.trackerKey,
              sourceKind: decision.sourceKind,
              documentationUrl: decision.url,
              parentSourceId: decision.parentSourceId,
              origin: decision.origin,
              reason: decision.reason,
              score: decision.score,
              threshold: decision.threshold,
            });
            continue;
          }

          await this.sourceProgress.publishDocumentationProgress(sessionId, plan, {
            type: "documentation_link_skipped",
            trackerKey: decision.trackerKey,
            sourceKind: decision.sourceKind,
            documentationUrl: decision.url,
            parentSourceId: decision.parentSourceId,
            origin: decision.origin,
            reason: decision.reason,
            score: decision.score,
            threshold: decision.threshold,
          });
        }

        const followUpDocumentation =
          followUpDiscovery.bindings.length > 0
            ? await this.documentationAcquisition.collect(
                followUpDiscovery.bindings,
                (event) =>
                  this.sourceProgress.publishDocumentationProgress(sessionId, plan, event),
              )
            : { collected: [], warnings: [] };

        const documentation: DocumentationBindingAcquisitionResult = {
          collected: [
            ...primaryDocumentation.collected,
            ...followUpDocumentation.collected,
          ],
          warnings: [
            ...primaryDocumentation.warnings,
            ...followUpDocumentation.warnings,
          ],
        };
  
        await this.publisher.publish(
          sessionId,
          this.events.documentationAcquisitionCompleted(plan),
        );
  
        this.logger.info("Analysis documentation acquisition completed", {
          module: "core/module-ai/sessions",
          operation: "documentation_acquisition",
          sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          requestedBindingsCount: documentationBindings.length,
          selectedFollowUpBindingsCount: followUpDiscovery.bindings.length,
          explicitBindingsCount: explicitDocumentationBindings.length,
          trackerAttachmentCandidateBindingsCount: trackerAttachmentBindings.length,
          effectiveBindingsCount:
            documentationBindings.length + followUpDiscovery.bindings.length,
          collectedCount: documentation.collected.length,
          warningsCount: documentation.warnings.length,
          collectedSources: documentation.collected.map((binding) => ({
            sourceId: binding.documentation.sourceId,
            trackerKey: binding.trackerKey,
            sourceKind: binding.sourceKind,
            contentType: binding.documentation.contentType,
            contentFamily: binding.documentation.contentFamily,
            readerToolName: binding.documentation.readerToolName,
            textChars: binding.documentation.text.length,
            truncated: binding.documentation.truncated,
            finalHost: this.safeHost(binding.documentation.finalUrl),
          })),
          warningCodes: this.countBy(
            documentation.warnings.map((warning) => warning.code),
          ),
          warningSamples: documentation.warnings.slice(0, 20).map((warning) => ({
            code: warning.code,
            sourceId: warning.sourceId,
            retryable: warning.retryable,
            category: warning.category,
            httpStatus: warning.httpStatus,
            metadata: warning.metadata ?? null,
          })),
        });
  
        return documentation;
      } finally {
        this.metrics.observedStage(
          AnalysisStage.DocumentationAcquisition,
          this.secondsSince(startedAt),
        );
      }
    }

  private documentationLinkSources(
    tracker: TrackerAcquisitionResult,
    primaryDocumentation: readonly BoundDocumentationSource[],
  ): readonly DocumentationLinkTextSource[] {
    const sources: DocumentationLinkTextSource[] = [];

    for (const task of tracker.tasks) {
      if (task.description.trim()) {
        sources.push({
          origin: "tracker_description",
          sourceId: `${task.sourceId}:description`,
          trackerKey: task.key,
          trackerSourceId: task.sourceId,
          trackerReference: task.browserUrl ?? task.key,
          baseUrl: task.browserUrl,
          text: task.description,
        });
      }

      task.comments.forEach((comment, index) => {
        if (!comment.text.trim()) return;
        sources.push({
          origin: "tracker_comment",
          sourceId: `${task.sourceId}:comment:${index + 1}`,
          trackerKey: task.key,
          trackerSourceId: task.sourceId,
          trackerReference: task.browserUrl ?? task.key,
          baseUrl: task.browserUrl,
          text: comment.text,
        });
      });
    }

    for (const binding of primaryDocumentation) {
      const baseUrl =
        binding.documentation.finalUrl.trim() ||
        binding.documentation.requestedUrl.trim() ||
        null;
      sources.push({
        origin: "documentation_source",
        sourceId: binding.documentation.sourceId,
        trackerKey: binding.trackerKey,
        trackerSourceId: binding.trackerSourceId,
        trackerReference: binding.trackerReference,
        baseUrl,
        text: binding.documentation.text,
      });
    }

    return sources;
  }
}
