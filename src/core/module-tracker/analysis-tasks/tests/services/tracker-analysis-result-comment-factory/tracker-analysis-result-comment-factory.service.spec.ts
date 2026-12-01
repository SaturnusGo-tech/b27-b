import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { TrackerAnalysisResultCommentFactoryService } from "../../../services/tracker-analysis-result-comment-factory/tracker-analysis-result-comment-factory.service";
import type { AnalysisAgentMetadataService } from "../../../../../module-ai/agent/services/analysis-agent-metadata/analysis-agent-metadata.service";
import { AnalysisMode } from "../../../../../module-ai/sessions/types/analysis-mode/analysis-mode";
import { AnalysisSessionStatus } from "../../../../../module-ai/sessions/types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../../../../module-ai/sessions/types/analysis-stage/analysis-stage";
import type { AnalysisScopeResultArtifact } from "../../../../../module-ai/analysis/types/analysis-result/analysis-result.types";
import type { AnalysisSessionRecord } from "../../../../../module-ai/sessions/types/analysis-session/analysis-session.types";

describe("Tracker analysis result comment factory", () => {
  it("publishes a compact human summary instead of splitting technical evidence into many comments", () => {
    const factory = new TrackerAnalysisResultCommentFactoryService(
      {
        trackerLimits: { maxCommentChars: 20_000 },
        sovaWebAppBaseUrl: "http://localhost:5001",
      } as AppConfigService,
      {
        build: () => ({
          enabled: true,
          executionMode: "internal",
          label: "Агент Sova: внутренние модели",
          models: [
            {
              providerScope: "internal",
              modelId: "glm-4-7",
              label: "GLM 4.7",
              routeLabel: "внутренний агент",
              roleLabels: ["аудит требований"],
            },
          ],
        }),
      } as unknown as AnalysisAgentMetadataService,
    );

    const comments = factory.createCompleted(
      createSession(),
      createLargeScopeResult(),
    );

    expect(comments).toHaveLength(1);
    expect(comments[0]).toContain("Что важно по ревью требований");
    expect(comments[0]).toContain("Что важно по тест-кейсам");
    expect(comments[0]).not.toContain("evidenceId=");
    expect(comments[0]).not.toContain("Источники:");
    expect(comments[0]).not.toContain("Обезличено");
    expect(comments[0]).not.toContain("часть 2 из");
  });
});

function createSession(): AnalysisSessionRecord {
  return {
    sessionId: "11111111-1111-4111-8111-111111111111",
    mode: AnalysisMode.RequirementsReviewAndTestCases,
    status: AnalysisSessionStatus.Completed,
    stage: AnalysisStage.Finished,
    revision: 1,
    idempotencyKey: null,
    request: {
      trackerReferences: [{ reference: "DOMYQA-1", includeChildTasks: true }],
      documentationBindings: [],
      mode: AnalysisMode.RequirementsReviewAndTestCases,
      modelSelection: { mode: "internal", modelId: "internal:auto" },
      language: "ru",
      template: {
        code: "requirements_completeness_review",
        version: "1.0.0",
      },
      populateTrackerTask: true,
      publishTestCasesToTms: false,
      wikiDocumentation: {
        writeConsent: false,
        mode: "draft_only",
        targetRootSlug: null,
        parentPageSlug: null,
        pageSlug: null,
        title: null,
      },
      idempotencyKey: null,
    },
    sourceContext: null,
    result: null,
    warnings: [],
    error: null,
    createdAt: "2026-06-05T00:00:00.000Z",
    updatedAt: "2026-06-05T00:00:00.000Z",
    completedAt: "2026-06-05T00:01:00.000Z",
  };
}

function createLargeScopeResult(): AnalysisScopeResultArtifact {
  const findings = Array.from({ length: 12 }, (_, index) => ({
    title: `Проблема ${index + 1}`,
    description:
      "Длинное описание наблюдения, которое должно попасть в короткую сводку, но не должно раскрывать технические evidence-id и source-id в Tracker.",
    impact:
      "Команда может пропустить критичный риск, если краткая сводка потеряет смысл наблюдения.",
    action:
      "Сохранить смысл наблюдения в публичной сводке без технических идентификаторов источников.",
    severity: index % 2 === 0 ? "critical" as const : "high" as const,
    sourceIds: [`tracker:DOMYQA-${index}`],
    evidenceRefs: [],
  }));
  const questions = Array.from({ length: 8 }, (_, index) => ({
    question: `Что делать с правилом ${index + 1}?`,
    rationale: "Нужно уточнить бизнес-правило до реализации и приёмки.",
    sourceIds: [`tracker:DOMYQA-${index}`],
    evidenceRefs: [],
  }));
  const cases = Array.from({ length: 20 }, (_, index) => ({
    id: `TC-${index + 1}`,
    title: `Проверка сценария ${index + 1}`,
    objective: "Проверить ключевой пользовательский сценарий без публикации полного набора шагов в Tracker.",
    preconditions: ["Подготовлены тестовые данные"],
    steps: [
      {
        action: "Выполнить действие",
        expectedResult: "Получить ожидаемый результат",
      },
    ],
    priority: "high" as const,
    testType: "functional" as const,
    sourceIds: [`tracker:DOMYQA-${index}`],
  }));

  return {
    scopeId: "scope:DOMYQA-1",
    scopeIndex: 1,
    scopesTotal: 1,
    trackerKey: "DOMYQA-1",
    trackerReference: "DOMYQA-1",
    trackerTitle: "Большой анализ",
    documentationCount: 0,
    sourceIndex: { primarySourceIds: [], usedSourceIds: [] },
    requirementsReview: {
      taskSummary: {
        title: "Большой анализ",
        goal: "Проверить требования и подготовить QA к разбору результата.",
        scope: ["Ревью требований", "Тестовые сценарии"],
        actors: ["QA"],
        systems: ["SOVA"],
        qaFocus: ["Проверить замечания и вопросы постановки."],
        coverage: "Разбор построен по тестовым источникам.",
      },
      taskSummaryPage: null,
      executiveSummary: "Короткое резюме результата анализа.",
      risks: findings,
      ambiguities: [],
      contradictions: [],
      gaps: [],
      dependencies: [],
      nonTestableAreas: [],
      criticalChecks: [],
      questions,
    },
    testCases: { cases },
    documentation: null,
    aiOutboundAuditTrail: [],
    generatedAt: "2026-06-05T00:01:00.000Z",
  };
}
