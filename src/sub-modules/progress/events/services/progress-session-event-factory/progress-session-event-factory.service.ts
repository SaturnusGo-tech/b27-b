import { Injectable } from "@nestjs/common";

import { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";
import { PROGRESS_SESSION_DIAGNOSTIC_CODES } from "../../constants/progress-session-diagnostic/progress-session-diagnostic.constants";
import { RuntimeDiagnosticPayloadService } from "../../../../diagnostics/runtime-diagnostics/services/runtime-diagnostic-payload/runtime-diagnostic-payload.service";
import type { ProgressEventDraft } from "../../types/progress-event/progress-event.types";
import { ProgressEventDraftBuilderService } from "../progress-event-draft-builder/progress-event-draft-builder.service";

@Injectable()
export class ProgressSessionEventFactoryService {
  public constructor(
    private readonly drafts: ProgressEventDraftBuilderService,
    private readonly diagnostics: RuntimeDiagnosticPayloadService,
  ) {}

  sessionCreated(): ProgressEventDraft {
    return this.drafts.event("session_created", AnalysisStage.SessionCreated, "completed", "Сессия анализа создана");
  }

  requestValidationStarted(): ProgressEventDraft {
    return this.drafts.stageStarted(AnalysisStage.RequestValidated, "Проверяю параметры анализа");
  }

  requestValidationCompleted(): ProgressEventDraft {
    return this.drafts.stageCompleted(AnalysisStage.RequestValidated, "Параметры анализа подтверждены");
  }

  referencesNormalizationStarted(): ProgressEventDraft {
    return this.drafts.stageStarted(
      AnalysisStage.ReferencesNormalized,
      "Нормализую ссылки, ключи задач и границы изолированных контуров",
    );
  }

  referencesNormalizationCompleted(): ProgressEventDraft {
    return this.drafts.stageCompleted(AnalysisStage.ReferencesNormalized, "Контуры анализа подготовлены");
  }

  outputValidationStarted(): ProgressEventDraft {
    return this.drafts.stageStarted(AnalysisStage.OutputValidation, "Проверяю структуру итогового результата");
  }

  outputValidationCompleted(): ProgressEventDraft {
    return this.drafts.stageCompleted(AnalysisStage.OutputValidation, "Итоговый результат соответствует контракту");
  }

  resultPersistenceStarted(): ProgressEventDraft {
    return this.drafts.stageStarted(AnalysisStage.Persistence, "Сохраняю согласованный результат");
  }

  resultPersistenceCompleted(): ProgressEventDraft {
    return this.drafts.stageCompleted(AnalysisStage.Persistence, "Результат сохранён");
  }

  sessionCompleted(warningsCount: number): ProgressEventDraft {
    const completedWithWarnings = warningsCount > 0;

    return this.drafts.event(
      "session_completed",
      AnalysisStage.Finished,
      "completed",
      completedWithWarnings ? "Анализ завершён, есть предупреждения" : "Анализ завершён",
      completedWithWarnings
        ? {
            warningsCount,
            ...this.diagnostics.create({
              severity: "warning",
              module: "core/module-ai/sessions",
              location: "AnalysisSessionPipelineService.execute",
              operation: "Финализация анализа с нефатальными предупреждениями",
              stage: AnalysisStage.Finished,
              code: PROGRESS_SESSION_DIAGNOSTIC_CODES.completedWithWarnings,
              message: `Анализ завершён с ${warningsCount} предупреждениями`,
              retryable: false,
              metadata: { warningsCount },
            }),
          }
        : undefined,
    );
  }

  sessionCancelled(reason: string): ProgressEventDraft {
    return this.drafts.event(
      "session_cancelled",
      AnalysisStage.Finished,
      "cancelled",
      "Анализ отменён пользователем",
      {
        code: "ANALYSIS_CANCELLED_BY_USER",
        reason,
        ...this.diagnostics.create({
          severity: "warning",
          module: "core/module-ai/sessions",
          location: "AnalysisSessionCancelService.cancel",
          operation: "Отмена анализа пользователем",
          stage: AnalysisStage.Finished,
          code: "ANALYSIS_CANCELLED_BY_USER",
          message: "Анализ был отменён пользователем",
          retryable: false,
          metadata: { reason },
        }),
      },
    );
  }

  resultPublicationWarning(code: string, message: string, sourceId?: string): ProgressEventDraft {
    return this.drafts.event("warning", AnalysisStage.Persistence, "warning", message, {
      code,
      sourceId: sourceId ?? null,
      ...this.diagnostics.create({
        severity: "warning",
        module: "core/module-tracker/analysis-tasks",
        location: "TrackerAnalysisResultPublicationService.publishCompleted",
        operation: "Публикация результата анализа в связанную Tracker-задачу",
        stage: AnalysisStage.Persistence,
        code,
        message,
        retryable: false,
        category: "external_dependency",
        metadata: { sourceId: sourceId ?? null },
      }),
    });
  }
}
