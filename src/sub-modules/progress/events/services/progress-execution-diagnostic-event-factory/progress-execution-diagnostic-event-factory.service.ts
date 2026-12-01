import { Injectable } from "@nestjs/common";

import { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";
import { PROGRESS_SESSION_DIAGNOSTIC_CODES } from "../../constants/progress-session-diagnostic/progress-session-diagnostic.constants";
import { RuntimeDiagnosticPayloadService } from "../../../../diagnostics/runtime-diagnostics/services/runtime-diagnostic-payload/runtime-diagnostic-payload.service";
import type {
  ProgressEventDraft,
  ProgressFailureContext,
} from "../../types/progress-event/progress-event.types";
import { ProgressEventDraftBuilderService } from "../progress-event-draft-builder/progress-event-draft-builder.service";

@Injectable()
export class ProgressExecutionDiagnosticEventFactoryService {
  public constructor(
    private readonly drafts: ProgressEventDraftBuilderService,
    private readonly diagnostics: RuntimeDiagnosticPayloadService,
  ) {}

  retryScheduled(
    attempt: number,
    maxAttempts: number,
    delayMs: number,
    failure: ProgressFailureContext,
  ): ProgressEventDraft {
    return this.drafts.event(
      "warning",
      AnalysisStage.SessionCreated,
      "warning",
      `Временный сбой исполнения; повтор ${attempt} из ${maxAttempts} запланирован через ${delayMs} мс`,
      {
        attempt,
        maxAttempts,
        delayMs,
        ...this.diagnostics.create({
          severity: "warning",
          module: "core/module-ai/execution",
          location: "AnalysisJobProcessorService.handleFailure",
          operation: "Постановка анализа на повторное выполнение",
          stage: AnalysisStage.SessionCreated,
          code: failure.code,
          message: failure.message,
          retryable: failure.retryable,
          category: failure.category,
          httpStatus: failure.httpStatus,
          metadata: {
            ...(failure.metadata ?? {}),
            attempt,
            maxAttempts,
            delayMs,
          },
        }),
      },
    );
  }


  providerReadinessWaiting(
    delayMs: number,
    failure: ProgressFailureContext,
  ): ProgressEventDraft {
    return this.drafts.event(
      "warning",
      AnalysisStage.SessionCreated,
      "warning",
      `SOVA ждёт доступность AI-провайдера; анализ продолжится автоматически через ${delayMs} мс`,
      {
        delayMs,
        ...this.diagnostics.create({
          severity: "warning",
          module: "core/module-ai/execution",
          location: "AnalysisJobProcessorService.handleFailure",
          operation: "Ожидание готовности AI-провайдера перед запуском анализа",
          stage: AnalysisStage.SessionCreated,
          code: failure.code,
          message: failure.message,
          retryable: failure.retryable,
          category: failure.category,
          httpStatus: failure.httpStatus,
          metadata: {
            ...(failure.metadata ?? {}),
            delayMs,
          },
        }),
      },
    );
  }

  recoveryScheduled(
    attempt: number,
    maxAttempts: number,
    failure: ProgressFailureContext,
  ): ProgressEventDraft {
    return this.drafts.event(
      "warning",
      AnalysisStage.SessionCreated,
      "warning",
      `Сессия была восстановлена после потери heartbeat; повтор ${attempt} из ${maxAttempts} запланирован и возвращён в очередь исполнения`,
      {
        attempt,
        maxAttempts,
        ...this.diagnostics.create({
          severity: "warning",
          module: "core/module-ai/execution",
          location: "AnalysisJobRecoveryService.recoverJob",
          operation: "Возврат зависшей job в очередь исполнения",
          stage: AnalysisStage.SessionCreated,
          code: failure.code || PROGRESS_SESSION_DIAGNOSTIC_CODES.recoveryScheduled,
          message: failure.message,
          retryable: failure.retryable,
          category: failure.category,
          httpStatus: failure.httpStatus,
          metadata: {
            ...(failure.metadata ?? {}),
            attempt,
            maxAttempts,
          },
        }),
      },
    );
  }

  sessionFailed(
    failure: ProgressFailureContext,
    attempts: number,
    maxAttempts: number,
  ): ProgressEventDraft {
    return this.drafts.event(
      "session_failed",
      AnalysisStage.Finished,
      "failed",
      "Анализ завершился ошибкой. Доступно безопасное описание состояния сессии",
      {
        attempts,
        maxAttempts,
        ...this.diagnostics.create({
          severity: "error",
          module: "core/module-ai/execution",
          location: "AnalysisJobFailureService.persistTerminalFailure",
          operation: "Фиксация терминальной ошибки анализа",
          stage: AnalysisStage.Finished,
          code: failure.code,
          message: failure.message,
          retryable: failure.retryable,
          category: failure.category,
          httpStatus: failure.httpStatus,
          metadata: {
            ...(failure.metadata ?? {}),
            attempts,
            maxAttempts,
          },
        }),
      },
    );
  }
}
