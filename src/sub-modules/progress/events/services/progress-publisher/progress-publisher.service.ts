import { Injectable } from "@nestjs/common";

import type {
  ProgressEvent,
  ProgressEventDraft,
  ProgressEventStatus,
} from "../../types/progress-event/progress-event.types";
import { ProgressEventsRepository } from "../../repositories/progress-events/progress-events.repository";

@Injectable()
export class ProgressPublisherService {
  public constructor(private readonly repository: ProgressEventsRepository) {}

  async publish(sessionId: string, draft: ProgressEventDraft): Promise<ProgressEvent> {
    if (draft.eventType === "stage_started") {
      await this.finalizeActiveStages(sessionId, "completed", draft);
    }

    if (this.isTerminal(draft)) {
      await this.finalizeActiveStages(
        sessionId,
        this.terminalStageStatus(draft),
        draft,
        true,
      );
    }

    return this.repository.append(sessionId, draft);
  }

  close(_sessionId: string): void {
    return;
  }

  private async finalizeActiveStages(
    sessionId: string,
    status: ProgressEventStatus,
    trigger: ProgressEventDraft,
    includeTriggerStage = false,
  ): Promise<void> {
    const active = new Map<ProgressEvent["stage"], ProgressEvent>();

    for (const event of await this.repository.listAfter(sessionId, 0)) {
      if (event.eventType === "stage_started") {
        active.set(event.stage, event);
        continue;
      }

      if (this.isTerminal(event)) {
        active.clear();
        continue;
      }

      if (event.eventType === "stage_completed") {
        active.delete(event.stage);
      }
    }

    for (const [stage] of active) {
      if (!includeTriggerStage && stage === trigger.stage) continue;

      await this.repository.append(sessionId, {
        eventType: "stage_completed",
        stage,
        status,
        message: this.finalizedStageMessage(status),
        payload: {
          autoFinalized: true,
          triggerEventType: trigger.eventType,
          triggerStage: trigger.stage,
          stageLabel: this.finalizedStageLabel(stage),
          eventLabel: this.finalizedStageEventLabel(status),
        },
      });
    }
  }

  private isTerminal(event: Pick<ProgressEventDraft, "eventType">): boolean {
    return (
      event.eventType === "session_completed" ||
      event.eventType === "session_failed" ||
      event.eventType === "session_cancelled"
    );
  }

  private terminalStageStatus(draft: ProgressEventDraft): ProgressEventStatus {
    if (draft.eventType === "session_failed") return "failed";
    if (draft.eventType === "session_cancelled") return "cancelled";
    return "completed";
  }

  private finalizedStageMessage(status: ProgressEventStatus): string {
    if (status === "failed") {
      return "Этап закрыт автоматически из-за ошибки анализа";
    }
    if (status === "cancelled") {
      return "Этап закрыт автоматически из-за отмены анализа";
    }
    return "Этап закрыт автоматически перед переходом к следующему шагу";
  }

  private finalizedStageLabel(stage: ProgressEvent["stage"]): string {
    if (stage === "session_created") return "Старт анализа";
    if (stage === "request_validated") return "Проверка запуска";
    if (stage === "references_normalized") return "Подготовка scope";
    if (stage === "tracker_acquisition") return "Чтение Tracker";
    if (stage === "documentation_acquisition") return "Чтение документов";
    if (stage === "context_assembly") return "Сверка контекста";
    if (stage === "requirements_review") return "Review требований";
    if (stage === "test_cases_generation") return "Тест-кейсы";
    if (stage === "output_validation") return "Проверка результата";
    if (stage === "persistence") return "Публикация результата";
    return "Финализация";
  }

  private finalizedStageEventLabel(status: ProgressEventStatus): string {
    if (status === "failed") return "Этап закрыт после ошибки";
    if (status === "cancelled") return "Этап закрыт после отмены";
    return "Этап закрыт при переходе дальше";
  }
}
