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
import { AnalysisScopeAcquisitionServiceContextBase } from "../context/analysis-scope-acquisition-context.base";

export abstract class AnalysisScopeAcquisitionServiceMetricsBase extends AnalysisScopeAcquisitionServiceContextBase {
  protected mergeDocumentationBindings(
      bindings: readonly NormalizedDocumentationBinding[],
    ): readonly NormalizedDocumentationBinding[] {
      const deduped = new Map<string, NormalizedDocumentationBinding>();
  
      for (const binding of bindings) {
        const key = this.normalizeDocumentationUrlKey(binding.documentationUrl);
        if (!deduped.has(key)) {
          deduped.set(key, binding);
        }
      }
  
      return [...deduped.values()];
    }
  protected normalizeDocumentationUrlKey(rawUrl: string): string {
      try {
        const url = new URL(rawUrl);
        url.hash = "";
        return url.toString();
      } catch {
        return rawUrl.trim();
      }
    }
  protected async assembleContext(
      sessionId: string,
      plan: AnalysisScopePlan,
      tracker: TrackerAcquisitionResult,
      boundDocumentation: DocumentationBindingAcquisitionResult["collected"],
      documentationWarnings: readonly DocumentationBindingAcquisitionWarning[],
    ) {
      const startedAt = Date.now();
  
      try {
        await this.enter(
          sessionId,
          AnalysisStage.ContextAssembly,
          this.events.contextAssemblyStarted(plan),
        );
  
        const context = this.contextAssembler.assemble({
          documentationBindings: boundDocumentation,
          documentationWarnings,
          tracker,
        });
  
        this.logger.info("Analysis context acquisition summary", {
          module: "core/module-ai/sessions",
          operation: "context_acquisition_summary",
          sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          trackerTasksCount: tracker.tasks.length,
          documentationBindingsCount: boundDocumentation.length,
          evidenceSegmentsCount: context.evidenceSegments.length,
          aiContextChars: context.aiContextText.length,
          warningCodes: this.countBy(context.warnings.map((warning) => warning.code)),
        });
  
        await this.publisher.publish(
          sessionId,
          this.events.contextAssemblyCompleted(plan),
        );
  
        return context;
      } finally {
        this.metrics.observedStage(
          AnalysisStage.ContextAssembly,
          this.secondsSince(startedAt),
        );
      }
    }
}
