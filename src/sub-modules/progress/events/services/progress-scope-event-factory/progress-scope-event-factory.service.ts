import { Injectable } from "@nestjs/common";

import type { AnalysisScopePlan } from "../../../../../core/module-ai/sessions/types/analysis-scope/analysis-scope.types";
import { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";
import type { ProgressEventDraft } from "../../types/progress-event/progress-event.types";
import { ProgressEventDraftBuilderService } from "../progress-event-draft-builder/progress-event-draft-builder.service";

@Injectable()
export class ProgressScopeEventFactoryService {
  public constructor(private readonly drafts: ProgressEventDraftBuilderService) {}

  analysisScopePlanned(scope: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.event(
      "analysis_scope_planned",
      AnalysisStage.ReferencesNormalized,
      "info",
      `Контур ${scope.scopeIndex} из ${scope.scopesTotal}: задача ${scope.root.key} поставлена в очередь`,
      this.drafts.scopePayload(scope),
    );
  }

  analysisScopeStarted(scope: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.event(
      "analysis_scope_started",
      AnalysisStage.TrackerAcquisition,
      "started",
      `Начинаю изолированный анализ задачи ${scope.root.key} (${scope.scopeIndex}/${scope.scopesTotal})`,
      this.drafts.scopePayload(scope),
    );
  }

  analysisScopeCompleted(scope: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.event(
      "analysis_scope_completed",
      AnalysisStage.OutputValidation,
      "completed",
      `Изолированный анализ задачи ${scope.root.key} завершён`,
      this.drafts.scopePayload(scope),
    );
  }

  trackerAcquisitionStarted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageStarted(
      AnalysisStage.TrackerAcquisition,
      scope
        ? `Контур ${scope.scopeIndex}/${scope.scopesTotal}: читаю Tracker-задачу ${scope.root.key}`
        : "Проверяю переданные задачи",
      this.drafts.optionalScopePayload(scope),
    );
  }

  trackerAcquisitionCompleted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageCompleted(
      AnalysisStage.TrackerAcquisition,
      scope
        ? `Tracker-контекст задачи ${scope.root.key} собран`
        : "Контекст Tracker собран",
      this.drafts.optionalScopePayload(scope),
    );
  }

  documentationAcquisitionStarted(
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.drafts.stageStarted(
      AnalysisStage.DocumentationAcquisition,
      scope
        ? `Контур ${scope.scopeIndex}/${scope.scopesTotal}: читаю документацию задачи ${scope.root.key}`
        : "Готовлю чтение документации",
      this.drafts.optionalScopePayload(scope),
    );
  }

  documentationAcquisitionCompleted(
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.drafts.stageCompleted(
      AnalysisStage.DocumentationAcquisition,
      scope
        ? `Чтение документации задачи ${scope.root.key} завершено`
        : "Чтение документации завершено",
      this.drafts.optionalScopePayload(scope),
    );
  }

  contextAssemblyStarted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageStarted(
      AnalysisStage.ContextAssembly,
      scope
        ? `Собираю изолированный контекст для задачи ${scope.root.key}`
        : "Собираю единый контекст для анализа",
      this.drafts.optionalScopePayload(scope),
    );
  }

  contextAssemblyCompleted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageCompleted(
      AnalysisStage.ContextAssembly,
      scope
        ? `Изолированный контекст задачи ${scope.root.key} подготовлен`
        : "Контекст анализа подготовлен",
      this.drafts.optionalScopePayload(scope),
    );
  }

  requirementsReviewStarted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageStarted(
      AnalysisStage.RequirementsReview,
      scope
        ? `Формирую review требований по задаче ${scope.root.key}`
        : "Анализирую полноту требований",
      this.drafts.optionalScopePayload(scope),
    );
  }

  requirementsReviewCompleted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageCompleted(
      AnalysisStage.RequirementsReview,
      scope
        ? `Review требований по задаче ${scope.root.key} подготовлен`
        : "Artifact тестирования требований подготовлен",
      this.drafts.optionalScopePayload(scope),
    );
  }

  testCasesGenerationStarted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageStarted(
      AnalysisStage.TestCasesGeneration,
      scope
        ? `Формирую тест-кейсы по задаче ${scope.root.key}`
        : "Формирую тест-кейсы",
      this.drafts.optionalScopePayload(scope),
    );
  }

  testCasesGenerationCompleted(scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.drafts.stageCompleted(
      AnalysisStage.TestCasesGeneration,
      scope
        ? `Тест-кейсы по задаче ${scope.root.key} сформированы`
        : "Тест-кейсы сформированы",
      this.drafts.optionalScopePayload(scope),
    );
  }
}
