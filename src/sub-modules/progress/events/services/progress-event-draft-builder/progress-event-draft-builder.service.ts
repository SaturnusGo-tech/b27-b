import { Injectable } from "@nestjs/common";

import type { AnalysisScopePlan } from "../../../../../core/module-ai/sessions/types/analysis-scope/analysis-scope.types";
import { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";
import type {
  ProgressEventDraft,
  ProgressPayload,
} from "../../types/progress-event/progress-event.types";

@Injectable()
export class ProgressEventDraftBuilderService {
  event(
    eventType: ProgressEventDraft["eventType"],
    stage: ProgressEventDraft["stage"],
    status: ProgressEventDraft["status"],
    message: string,
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    const displayPayload = this.displayPayload(eventType, stage, status, payload);

    return {
      eventType,
      stage,
      status,
      message,
      ...(Object.keys(displayPayload).length > 0 ? { payload: displayPayload } : {}),
    };
  }

  stageStarted(
    stage: ProgressEventDraft["stage"],
    message: string,
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    return this.event("stage_started", stage, "started", message, payload);
  }

  stageCompleted(
    stage: ProgressEventDraft["stage"],
    message: string,
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    return this.event(
      "stage_completed",
      stage,
      "completed",
      message,
      payload,
    );
  }

  scopePayload(scope: AnalysisScopePlan): ProgressPayload {
    return {
      scopeId: scope.scopeId,
      scopeIndex: scope.scopeIndex,
      scopesTotal: scope.scopesTotal,
      trackerKey: scope.root.key,
      trackerReference: scope.root.input,
      documentationCount: scope.documentationBindings.length,
    };
  }

  optionalScopePayload(scope?: AnalysisScopePlan): ProgressPayload {
    return scope ? this.scopePayload(scope) : {};
  }

  private displayPayload(
    eventType: ProgressEventDraft["eventType"],
    stage: ProgressEventDraft["stage"],
    status: ProgressEventDraft["status"],
    payload?: ProgressPayload,
  ): ProgressPayload {
    return {
      ...(payload ?? {}),
      workflowNodeId: this.resolveWorkflowNodeId(eventType, stage, payload),
      stageLabel: this.resolveStageLabel(stage, eventType, payload),
      eventLabel: this.resolveEventLabel(eventType, status, payload),
    };
  }

  private resolveWorkflowNodeId(
    eventType: ProgressEventDraft["eventType"],
    stage: ProgressEventDraft["stage"],
    payload?: ProgressPayload,
  ): string {
    const explicitWorkflowNodeId = this.readString(payload?.workflowNodeId);
    if (explicitWorkflowNodeId) {
      return explicitWorkflowNodeId;
    }

    const chunkId = this.readString(payload?.chunkId);
    if (chunkId) {
      return chunkId;
    }

    const artifactStreamId = this.readString(payload?.artifactStreamId);
    if (artifactStreamId) {
      return artifactStreamId;
    }

    const sourceType = this.readString(payload?.sourceType);
    const taskKey = this.readString(payload?.taskKey) ?? this.readString(payload?.trackerKey);
    const toolName = this.readString(payload?.toolName);
    const message = this.readString(payload?.message)?.toLocaleLowerCase("ru-RU") ?? "";

    if (sourceType === "tracker" && taskKey) {
      if (typeof payload?.historySignalsCount === "number") return `history-${taskKey}`;
      if (typeof payload?.commentsCount === "number") return `comments-${taskKey}`;
      if (typeof payload?.linksCount === "number") return `task-${taskKey}`;
      if (typeof payload?.descriptionChars === "number") return `task-${taskKey}`;
      return `task-${taskKey}`;
    }

    if (sourceType === "documentation" && taskKey) {
      return `attachments-${taskKey}`;
    }

    if (sourceType === "vlm" && taskKey) {
      return `images-${taskKey}`;
    }

    if (toolName?.includes("tms_test_cases_knowledge")) return "knowledge-tms-profile";
    if (toolName?.includes("tracker_publication")) return "tracker-publication";
    if (toolName?.includes("wiki")) return "wiki-publication";
    if (toolName?.includes("tms")) return "tms-publication";
    if (toolName?.includes("browser")) return "browser";
    if (toolName?.includes("context")) return "context";
    if (toolName?.includes("artifact")) return "agent";
    if (toolName?.includes("documentation")) return "wiki-publication";

    if (stage === AnalysisStage.TrackerAcquisition) return "context";
    if (stage === AnalysisStage.DocumentationAcquisition) return "context";
    if (stage === AnalysisStage.ContextAssembly) return "context";
    if (stage === AnalysisStage.RequirementsReview) return "review-final-review";
    if (stage === AnalysisStage.TestCasesGeneration) return "test-cases-final-review";
    if (stage === AnalysisStage.OutputValidation) return "agent";
    if (stage === AnalysisStage.Persistence) {
      if (message.includes("wiki") || message.includes("вики")) return "wiki-publication";
      if (message.includes("tms") || message.includes("тмс")) return "tms-publication";
      if (message.includes("tracker") || message.includes("трекер")) return "tracker-publication";
      return "agent";
    }
    if (
      stage === AnalysisStage.Finished ||
      eventType === "analysis_completed" ||
      eventType === "session_completed"
    ) {
      return "ready";
    }

    return "start";
  }

  private resolveStageLabel(
    stage: ProgressEventDraft["stage"],
    eventType: ProgressEventDraft["eventType"],
    payload?: ProgressPayload,
  ): string {
    const sourceType = this.readString(payload?.sourceType);

    if (sourceType === "tracker") {
      if (typeof payload?.historySignalsCount === "number") return "История задачи";
      if (typeof payload?.commentsCount === "number") return "Комментарии задачи";
      if (typeof payload?.descriptionChars === "number") return "Описание задачи";
      if (typeof payload?.linksCount === "number") return "Связи задачи";
      return "Задача Tracker";
    }

    if (sourceType === "documentation") {
      return "Документация";
    }

    if (sourceType === "vlm") {
      return "Визуальный анализ";
    }

    const toolName = this.readString(payload?.toolName);
    if (toolName) {
      if (toolName.includes("tms_test_cases_knowledge")) return "QA-эталоны TMS";
      if (toolName.includes("browser")) return "Браузерный обход";
      if (toolName.includes("tms")) return "Публикация в TMS";
      if (toolName.includes("wiki") || toolName.includes("documentation")) {
        return "Wiki-документация";
      }
      if (toolName.includes("context")) return "Сверка контекста";
    }

    if (eventType === "agent_step_started" || eventType === "agent_step_completed") {
      return "Шаг агента";
    }

    if (stage === AnalysisStage.SessionCreated) return "Старт анализа";
    if (stage === AnalysisStage.RequestValidated) return "Проверка запуска";
    if (stage === AnalysisStage.ReferencesNormalized) return "Подготовка scope";
    if (stage === AnalysisStage.TrackerAcquisition) return "Чтение Tracker";
    if (stage === AnalysisStage.DocumentationAcquisition) return "Чтение документов";
    if (stage === AnalysisStage.ContextAssembly) return "Сверка контекста";
    if (stage === AnalysisStage.RequirementsReview) return "Review требований";
    if (stage === AnalysisStage.TestCasesGeneration) return "Тест-кейсы";
    if (stage === AnalysisStage.OutputValidation) return "Проверка результата";
    if (stage === AnalysisStage.Persistence) return "Публикация результата";
    if (stage === AnalysisStage.Finished) return "Финализация";

    return "Событие анализа";
  }

  private resolveEventLabel(
    eventType: ProgressEventDraft["eventType"],
    status: ProgressEventDraft["status"],
    payload?: ProgressPayload,
  ): string {
    const sourceType = this.readString(payload?.sourceType);
    const taskKey = this.readString(payload?.taskKey) ?? this.readString(payload?.trackerKey);

    if (sourceType === "tracker" && taskKey) {
      if (typeof payload?.historySignalsCount === "number") return `Проверена история ${taskKey}`;
      if (typeof payload?.commentsCount === "number") return `Проверены комментарии ${taskKey}`;
      if (typeof payload?.descriptionChars === "number") return `Проверено описание ${taskKey}`;
      if (typeof payload?.linksCount === "number") return `Проверены связи ${taskKey}`;
      return status === "started" ? `Открыта задача ${taskKey}` : `Задача ${taskKey} добавлена`;
    }

    if (sourceType === "documentation" && taskKey) {
      return status === "started"
        ? `Открыт документ для ${taskKey}`
        : `Документ по ${taskKey} добавлен`;
    }

    if (sourceType === "vlm") {
      const fileName = this.readString(payload?.fileName);
      const suffix = fileName ? `: ${fileName}` : taskKey ? ` ${taskKey}` : "";
      if (this.readString(payload?.visualObservation)) {
        return `Картинка проанализирована${suffix}`;
      }
      return status === "started"
        ? `Картинка отправлена в VLM${suffix}`
        : `Визуальное наблюдение добавлено${suffix}`;
    }

    const toolName = this.readString(payload?.toolName);
    if (toolName?.includes("tms_test_cases_knowledge")) {
      return status === "started"
        ? "SOVA ищет QA-эталоны в TMS"
        : "QA-профиль TMS подготовлен";
    }

    if (eventType === "session_created") return "Создана сессия";
    if (eventType === "stage_started") return "Начат этап";
    if (eventType === "stage_completed") return "Этап завершён";
    if (eventType === "analysis_scope_planned") return "Scope поставлен в очередь";
    if (eventType === "analysis_scope_started") return "Scope взят в работу";
    if (eventType === "analysis_scope_completed") return "Scope завершён";
    if (eventType === "agent_run_started") return "Агент запущен";
    if (eventType === "agent_step_started") return "Агент выбрал шаг";
    if (eventType === "agent_step_completed") return "Шаг агента завершён";
    if (eventType === "agent_step_failed") return "Шаг агента завершился ошибкой";
    if (eventType === "agent_run_completed") return "Агент завершил работу";
    if (eventType === "agent_run_failed") return "Агент остановился с ошибкой";
    if (eventType === "source_read_started") return "Источник открыт";
    if (eventType === "source_read_completed") return "Источник прочитан";
    if (eventType === "source_read_failed") return "Источник недоступен";
    if (eventType === "warning") return "Предупреждение";
    if (eventType === "analysis_completed") return "Артефакты готовы";
    if (eventType === "session_completed") return "Анализ завершён";
    if (eventType === "session_failed") return "Анализ завершился ошибкой";
    if (eventType === "session_cancelled") return "Анализ отменён";

    return "Событие анализа";
  }

  private readString(value: unknown): string | null {
    return typeof value === "string" && value.trim() ? value.trim() : null;
  }
}
