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
import { AnalysisScopeAcquisitionServiceMetricsBase } from "../metrics/analysis-scope-acquisition-metrics.base";

export abstract class AnalysisScopeAcquisitionServiceFlow05Base extends AnalysisScopeAcquisitionServiceMetricsBase {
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
  protected secondsSince(startedAt: number): number {
      return Math.max((Date.now() - startedAt) / 1000, 0);
    }
  protected sum(values: readonly number[]): number {
      return values.reduce((total, value) => total + value, 0);
    }
  protected countBy(values: readonly string[]): Readonly<Record<string, number>> {
      return values.reduce<Record<string, number>>((accumulator, value) => {
        accumulator[value] = (accumulator[value] ?? 0) + 1;
        return accumulator;
      }, {});
    }
  protected safeHost(value: string): string | null {
      try {
        return new URL(value).hostname;
      } catch {
        return null;
      }
    }
}
