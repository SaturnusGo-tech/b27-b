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
import { DocumentationLinkDiscoveryService } from "../../../../../../sub-modules/documentation/acquisition/services/documentation-link-discovery/documentation-link-discovery.service";
import { ProgressEventFactoryService } from "../../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { TrackerGraphTraversalService } from "../../../../../module-tracker/acquisition/services/tracker-graph-traversal/tracker-graph-traversal.service";
import type { TrackerAcquisitionResult } from "../../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import { AnalysisSessionsRepository } from "../../../repositories/analysis-sessions/analysis-sessions.repository";
import type {
  AnalysisScopeAcquisitionResult,
  AnalysisScopePlan,
} from "../../../types/analysis-scope/analysis-scope.types";
import { AnalysisSessionStatus } from "../../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../../types/analysis-stage/analysis-stage";
import { AnalysisScopeSourceProgressService } from "../../analysis-scope-source-progress/analysis-scope-source-progress.service";
export abstract class AnalysisScopeAcquisitionServiceRuntimeBase {
  protected abstract readonly repository: AnalysisSessionsRepository;
  protected abstract readonly tracker: TrackerGraphTraversalService;
  protected abstract readonly attachmentBindings: DocumentationAttachmentBindingService;
  protected abstract readonly documentationAcquisition: DocumentationBindingAcquisitionService;
  protected abstract readonly documentationLinkDiscovery: DocumentationLinkDiscoveryService;
  protected abstract readonly contextAssembler: AnalysisContextAssemblerService;
  protected abstract readonly events: ProgressEventFactoryService;
  protected abstract readonly publisher: ProgressPublisherService;
  protected abstract readonly metrics: AppMetricsService;
  protected abstract readonly sourceProgress: AnalysisScopeSourceProgressService;
  protected abstract readonly logger: StructuredLoggerService;
  abstract acquire(
      sessionId: string,
      plan: AnalysisScopePlan,
    ): Promise<AnalysisScopeAcquisitionResult>;
  protected abstract collectTracker(
      sessionId: string,
      plan: AnalysisScopePlan,
    ): Promise<TrackerAcquisitionResult>;
  protected abstract collectDocumentation(
      sessionId: string,
      plan: AnalysisScopePlan,
      tracker: TrackerAcquisitionResult,
    ): Promise<DocumentationBindingAcquisitionResult>;
  protected abstract mergeDocumentationBindings(
      bindings: readonly NormalizedDocumentationBinding[],
    ): readonly NormalizedDocumentationBinding[];
  protected abstract normalizeDocumentationUrlKey(rawUrl: string): string;
  protected abstract assembleContext(
      sessionId: string,
      plan: AnalysisScopePlan,
      tracker: TrackerAcquisitionResult,
      boundDocumentation: DocumentationBindingAcquisitionResult["collected"],
      documentationWarnings: readonly DocumentationBindingAcquisitionWarning[],
    ): Promise<SourceContext>;
  protected abstract enter(
      sessionId: string,
      stage: AnalysisStage,
      event: ReturnType<ProgressEventFactoryService["stageStarted"]>,
    ): Promise<void>;
  protected abstract secondsSince(startedAt: number): number;
  protected abstract sum(values: readonly number[]): number;
  protected abstract countBy(values: readonly string[]): Readonly<Record<string, number>>;
  protected abstract safeHost(value: string): string | null;
}
