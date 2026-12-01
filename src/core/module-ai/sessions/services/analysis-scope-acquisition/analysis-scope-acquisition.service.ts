import { Injectable } from "@nestjs/common";

import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisContextAssemblerService } from "../../../context/services/analysis-context-assembler/analysis-context-assembler.service";
import type {
  DocumentationBindingAcquisitionResult,
  DocumentationBindingAcquisitionWarning,
  NormalizedDocumentationBinding,
} from "../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import { DocumentationBindingAcquisitionService } from "../../../../../sub-modules/documentation/acquisition/services/documentation-binding-acquisition/documentation-binding-acquisition.service";
import { DocumentationAttachmentBindingService } from "../../../../../sub-modules/documentation/acquisition/services/documentation-attachment-binding/documentation-attachment-binding.service";
import { DocumentationLinkDiscoveryService } from "../../../../../sub-modules/documentation/acquisition/services/documentation-link-discovery/documentation-link-discovery.service";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { TrackerGraphTraversalService } from "../../../../module-tracker/acquisition/services/tracker-graph-traversal/tracker-graph-traversal.service";
import type { TrackerAcquisitionResult } from "../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";
import { AnalysisSessionsRepository } from "../../repositories/analysis-sessions/analysis-sessions.repository";
import type {
  AnalysisScopeAcquisitionResult,
  AnalysisScopePlan,
} from "../../types/analysis-scope/analysis-scope.types";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../types/analysis-stage/analysis-stage";
import { AnalysisScopeSourceProgressService } from "../analysis-scope-source-progress/analysis-scope-source-progress.service";
import { AnalysisScopeAcquisitionServiceFlow05Base } from "./flow-05/analysis-scope-acquisition-flow-05.base";

@Injectable()
export class AnalysisScopeAcquisitionService extends AnalysisScopeAcquisitionServiceFlow05Base {
  public constructor(
      protected readonly repository: AnalysisSessionsRepository,
      protected readonly tracker: TrackerGraphTraversalService,
      protected readonly attachmentBindings: DocumentationAttachmentBindingService,
      protected readonly documentationAcquisition: DocumentationBindingAcquisitionService,
      protected readonly documentationLinkDiscovery: DocumentationLinkDiscoveryService,
      protected readonly contextAssembler: AnalysisContextAssemblerService,
      protected readonly events: ProgressEventFactoryService,
      protected readonly publisher: ProgressPublisherService,
      protected readonly metrics: AppMetricsService,
      protected readonly sourceProgress: AnalysisScopeSourceProgressService,
      protected readonly logger: StructuredLoggerService,
    ) {
      super();
    }
}
