import { Injectable } from "@nestjs/common";

import type { AnalysisScopePlan } from "../../../../../core/module-ai/sessions/types/analysis-scope/analysis-scope.types";
import { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";
import { RuntimeDiagnosticPayloadService } from "../../../../diagnostics/runtime-diagnostics/services/runtime-diagnostic-payload/runtime-diagnostic-payload.service";
import type {
  ProgressEventDraft,
  ProgressFailureContext,
} from "../../types/progress-event/progress-event.types";
import { ProgressEventDraftBuilderService } from "../progress-event-draft-builder/progress-event-draft-builder.service";

@Injectable()
export class ProgressDocumentationSourceEventFactoryService {
  public constructor(
    private readonly drafts: ProgressEventDraftBuilderService,
    private readonly diagnostics: RuntimeDiagnosticPayloadService,
  ) {}

  documentationReading(
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    documentationUrl: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.documentationEvent(
      "source_read_started",
      "started",
      `Агент Sova открыл ${this.formatSourceLabel(sourceKind, documentationUrl)} для задачи ${taskKey}`,
      taskKey,
      sourceId,
      sourceKind,
      scope,
      {
        documentationHost: this.safeHost(documentationUrl),
        documentationUrl,
      },
    );
  }

  documentationCollected(
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    contentFamily: string,
    readerToolName: string,
    textChars: number,
    truncated: boolean,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.documentationEvent(
      "source_read_completed",
      "completed",
      `Агент Sova получил контекст из ${this.formatContentFamily(contentFamily)} для задачи ${taskKey}`,
      taskKey,
      sourceId,
      sourceKind,
      scope,
      {
        contentFamily,
        readerToolName,
        textChars,
        truncated,
      },
    );
  }

  documentationLinkSelected(
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    documentationUrl: string,
    parentSourceId: string,
    origin: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.documentationEvent(
      "source_read_started",
      "started",
      `SOVA выбрала связанную документацию для задачи ${taskKey}: ${this.compactReason(reason)}`,
      taskKey,
      sourceId,
      sourceKind,
      scope,
      {
        sourceType: "documentation_link",
        documentationUrl,
        documentationHost: this.safeHost(documentationUrl),
        parentSourceId,
        origin,
        linkDecision: "selected",
        decisionReason: reason,
        score,
        threshold,
      },
    );
  }

  documentationLinkSkipped(
    taskKey: string,
    sourceKind: string,
    documentationUrl: string,
    parentSourceId: string,
    origin: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.documentationEvent(
      "source_read_completed",
      "completed",
      `SOVA не открывает ссылку из ${this.formatOrigin(origin)}: ${this.compactReason(reason)}`,
      taskKey,
      parentSourceId,
      sourceKind,
      scope,
      {
        sourceType: "documentation_link",
        documentationUrl,
        documentationHost: this.safeHost(documentationUrl),
        parentSourceId,
        origin,
        linkDecision: "skipped",
        decisionReason: reason,
        score,
        threshold,
      },
    );
  }

  documentationFailed(
    taskKey: string,
    sourceId: string,
    failure: ProgressFailureContext,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    const scopePayload = this.drafts.optionalScopePayload(scope);

    return this.drafts.event(
      "source_read_failed",
      AnalysisStage.DocumentationAcquisition,
      "warning",
      `Не удалось прочитать документацию для задачи ${taskKey}; продолжаю с доступными материалами`,
      {
        sourceType: "documentation",
        taskKey,
        sourceId,
        sourceKind: failure.metadata?.sourceKind ?? null,
        code: failure.code,
        acquisitionProgressOnly: true,
        workflowFocusDisabled: true,
        visualTraceFocusDisabled: true,
        ...scopePayload,
        workflowNodeId: "context",
        ...this.diagnostics.create({
          severity: "warning",
          module: "sub-modules/documentation/acquisition",
          location: "DocumentationBindingAcquisitionService.collect",
          operation: "Чтение документации, связанной с Tracker-задачей",
          stage: AnalysisStage.DocumentationAcquisition,
          code: failure.code,
          message: failure.message,
          retryable: failure.retryable,
          category: failure.category,
          httpStatus: failure.httpStatus,
          metadata: {
            ...(failure.metadata ?? {}),
            taskKey,
            sourceId,
            ...scopePayload,
          },
        }),
      },
    );
  }

  private documentationEvent(
    eventType: "source_read_started" | "source_read_completed",
    status: "started" | "completed",
    message: string,
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    scope?: AnalysisScopePlan,
    metrics: Readonly<Record<string, string | number | boolean | null>> = {},
  ): ProgressEventDraft {
    return this.drafts.event(
      eventType,
      AnalysisStage.DocumentationAcquisition,
      status,
      message,
      {
        sourceType: "documentation",
        taskKey,
        sourceId,
        sourceKind,
        ...metrics,
        ...this.drafts.optionalScopePayload(scope),
        acquisitionProgressOnly: true,
        workflowFocusDisabled: true,
        visualTraceFocusDisabled: true,
        workflowNodeId: "context",
      },
    );
  }

  private formatSourceLabel(sourceKind: string, rawUrl: string): string {
    const extension = this.extension(rawUrl);
    if (extension) {
      return `${extension.toUpperCase().replace(".", "")}-документ`;
    }

    if (sourceKind === "wiki") return "Wiki-документацию";
    if (sourceKind === "tracker") return "Tracker-документацию";
    if (sourceKind === "tms") return "TMS-документацию";
    return "документацию";
  }

  private formatContentFamily(contentFamily: string): string {
    if (contentFamily === "pdf") return "PDF-документа";
    if (contentFamily === "word") return "Word-документа";
    if (contentFamily === "spreadsheet") return "табличного документа";
    if (contentFamily === "html") return "HTML-документа";
    if (contentFamily === "markdown") return "Markdown-документа";
    return "текстового документа";
  }

  private extension(rawUrl: string): string {
    try {
      return new URL(rawUrl).pathname.match(/\.[a-z0-9]+$/i)?.[0] ?? "";
    } catch {
      return "";
    }
  }

  private safeHost(rawUrl: string): string | null {
    try {
      return new URL(rawUrl).hostname;
    } catch {
      return null;
    }
  }

  private compactReason(reason: string): string {
    return reason.length > 150 ? `${reason.slice(0, 147)}...` : reason;
  }

  private formatOrigin(origin: string): string {
    if (origin === "tracker_description") return "описания задачи";
    if (origin === "tracker_comment") return "комментария";
    if (origin === "documentation_source") return "документа";
    return "источника";
  }
}
