import { Injectable } from "@nestjs/common";

import type { AnalysisScopePlan } from "../../../../../core/module-ai/sessions/types/analysis-scope/analysis-scope.types";
import { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";
import { RuntimeDiagnosticPayloadService } from "../../../../diagnostics/runtime-diagnostics/services/runtime-diagnostic-payload/runtime-diagnostic-payload.service";
import { PROGRESS_TRACKER_LIMIT_WARNING_BY_KIND } from "../../constants/progress-source-warning/progress-source-warning.constants";
import type {
  ProgressEventDraft,
  ProgressFailureContext,
} from "../../types/progress-event/progress-event.types";
import { ProgressEventDraftBuilderService } from "../progress-event-draft-builder/progress-event-draft-builder.service";

@Injectable()
export class ProgressTrackerSourceEventFactoryService {
  public constructor(
    private readonly drafts: ProgressEventDraftBuilderService,
    private readonly diagnostics: RuntimeDiagnosticPayloadService,
  ) {}

  trackerOpening(
    taskKey: string,
    relation: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_started",
      "started",
      `Открываю ${this.formatRelationSubject(relation)} ${taskKey}`,
      taskKey,
      relation,
      scope,
    );
  }

  trackerCollected(
    taskKey: string,
    relation: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_completed",
      "completed",
      `${this.formatCompletedRelationSubject(relation)} ${taskKey} добавлена в контекст`,
      taskKey,
      relation,
      scope,
    );
  }

  trackerDescriptionCollected(
    taskKey: string,
    relation: string,
    descriptionChars: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_completed",
      "completed",
      descriptionChars > 0
        ? `Описание задачи ${taskKey} прочитано`
        : `В задаче ${taskKey} нет описания`,
      taskKey,
      relation,
      scope,
      { descriptionChars },
    );
  }

  trackerCommentsCollected(
    taskKey: string,
    relation: string,
    commentsCount: number,
    commentTextChars: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_completed",
      "completed",
      commentsCount > 0
        ? `Комментарии задачи ${taskKey} прочитаны: ${commentsCount}`
        : `В задаче ${taskKey} нет комментариев`,
      taskKey,
      relation,
      scope,
      { commentsCount, commentTextChars },
    );
  }

  trackerHistoryCollected(
    taskKey: string,
    relation: string,
    historySignalsCount: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_completed",
      "completed",
      historySignalsCount > 0
        ? `История задачи ${taskKey} проанализирована: важных изменений ${historySignalsCount}`
        : `История задачи ${taskKey} прочитана: рискованных изменений не найдено`,
      taskKey,
      relation,
      scope,
      { historySignalsCount },
    );
  }

  trackerLinksCollected(
    taskKey: string,
    relation: string,
    linksCount: number,
    traversalLinksCount: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_completed",
      "completed",
      traversalLinksCount > 0
        ? `Связи задачи ${taskKey} прочитаны: ${traversalLinksCount} для обхода`
        : `Связи задачи ${taskKey} прочитаны`,
      taskKey,
      relation,
      scope,
      { linksCount, traversalLinksCount },
    );
  }

  trackerLinkPromoted(
    taskKey: string,
    relation: string,
    linkedKey: string,
    linkedRelation: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_started",
      "started",
      `SOVA добавила связанную задачу ${linkedKey} в scope: ${this.compactReason(reason)}`,
      taskKey,
      relation,
      scope,
      {
        sourceType: "tracker_link_frontier",
        linkedKey,
        linkedRelation,
        linkDecision: "promoted",
        decisionReason: reason,
        score,
        threshold,
      },
    );
  }

  trackerLinkSkipped(
    taskKey: string,
    relation: string,
    linkedKey: string,
    linkedRelation: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.trackerEvent(
      "source_read_completed",
      "completed",
      `SOVA не раскрывает связь ${linkedKey}: ${this.compactReason(reason)}`,
      taskKey,
      relation,
      scope,
      {
        sourceType: "tracker_link_frontier",
        linkedKey,
        linkedRelation,
        linkDecision: "skipped",
        decisionReason: reason,
        score,
        threshold,
      },
    );
  }

  trackerFailed(
    taskKey: string,
    relation: string,
    failure: ProgressFailureContext,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    const scopePayload = this.drafts.optionalScopePayload(scope);

    return this.drafts.event(
      "source_read_failed",
      AnalysisStage.TrackerAcquisition,
      "warning",
      `Не удалось прочитать задачу ${taskKey}; продолжаю с доступными материалами`,
      {
        sourceType: "tracker",
        taskKey,
        relation,
        acquisitionProgressOnly: true,
        workflowFocusDisabled: true,
        visualTraceFocusDisabled: true,
        ...scopePayload,
        workflowNodeId: "context",
        ...this.diagnostics.create({
          severity: "warning",
          module: "core/module-tracker/acquisition",
          location: "TrackerGraphTraversalService.collect",
          operation: "Чтение Tracker-задачи",
          stage: AnalysisStage.TrackerAcquisition,
          code: failure.code,
          message: failure.message,
          retryable: failure.retryable,
          category: failure.category,
          httpStatus: failure.httpStatus,
          metadata: {
            ...(failure.metadata ?? {}),
            taskKey,
            relation,
            ...scopePayload,
          },
        }),
      },
    );
  }

  limitWarning(
    limit: keyof typeof PROGRESS_TRACKER_LIMIT_WARNING_BY_KIND,
    key?: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    const warning = PROGRESS_TRACKER_LIMIT_WARNING_BY_KIND[limit];
    const scopePayload = this.drafts.optionalScopePayload(scope);

    return this.drafts.event(
      "warning",
      AnalysisStage.TrackerAcquisition,
      "warning",
      "Часть дочерних задач пропущена из-за безопасных лимитов обхода",
      {
        limit,
        taskKey: key ?? null,
        acquisitionProgressOnly: true,
        workflowFocusDisabled: true,
        visualTraceFocusDisabled: true,
        ...scopePayload,
        workflowNodeId: "context",
        ...this.diagnostics.create({
          severity: "warning",
          module: "core/module-tracker/acquisition",
          location: "TrackerGraphTraversalService.collect",
          operation: "Контроль безопасных лимитов обхода Tracker-графа",
          stage: AnalysisStage.TrackerAcquisition,
          code: warning.code,
          message: warning.message,
          retryable: false,
          category: "business_validation",
          metadata: {
            limit,
            taskKey: key ?? null,
            ...scopePayload,
          },
        }),
      },
    );
  }

  private trackerEvent(
    eventType: "source_read_started" | "source_read_completed",
    status: "started" | "completed",
    message: string,
    taskKey: string,
    relation: string,
    scope?: AnalysisScopePlan,
    metrics: Readonly<Record<string, string | number | boolean | null>> = {},
  ): ProgressEventDraft {
    return this.drafts.event(eventType, AnalysisStage.TrackerAcquisition, status, message, {
      sourceType: "tracker",
      taskKey,
      relation,
      ...metrics,
      ...this.drafts.optionalScopePayload(scope),
      acquisitionProgressOnly: true,
      workflowFocusDisabled: true,
      visualTraceFocusDisabled: true,
      workflowNodeId: "context",
    });
  }

  private formatRelationSubject(relation: string): string {
    if (relation === "root") return "основную задачу";
    if (relation === "project_task") return "задачу проекта";
    if (relation === "portfolio_task") return "задачу портфеля";
    if (relation === "child") return "дочернюю задачу";
    if (relation === "epic") return "связанный эпик";
    if (relation === "blocked_by") return "блокер";
    if (relation === "blocks") return "блокируемую задачу";
    if (relation === "depends_on") return "зависимость";
    if (relation === "duplicates") return "дубликат";
    if (relation === "related") return "связанную задачу";
    return "задачу";
  }

  private formatCompletedRelationSubject(relation: string): string {
    if (relation === "root") return "Основная задача";
    if (relation === "project_task") return "Задача проекта";
    if (relation === "portfolio_task") return "Задача портфеля";
    if (relation === "child") return "Дочерняя задача";
    if (relation === "epic") return "Связанный эпик";
    if (relation === "blocked_by") return "Блокер";
    if (relation === "blocks") return "Блокируемая задача";
    if (relation === "depends_on") return "Зависимость";
    if (relation === "duplicates") return "Дубликат";
    if (relation === "related") return "Связанная задача";
    return "Задача";
  }

  private compactReason(reason: string): string {
    return reason.length > 150 ? `${reason.slice(0, 147)}...` : reason;
  }
}
