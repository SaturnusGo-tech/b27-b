import { ReviewAnalyticsFocusService } from "../../../services/review-analytics-focus/review-analytics-focus.service";
import { AnalysisMode } from "../../../../sessions/types/analysis-mode/analysis-mode";
import type { AnalysisResultArtifact } from "../../../types/analysis-result/analysis-result.types";
import type { RequirementsEvidenceReference } from "../../../types/requirements-evidence/requirements-evidence.types";
import type {
  RequirementsFinding,
  RequirementsReviewArtifact,
} from "../../../types/requirements-review/requirements-review.types";
import type { ReviewAnalyticsFocus } from "../../../types/review-analytics-focus/review-analytics-focus.types";
import type { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";

function createService(): ReviewAnalyticsFocusService {
  const logger = { warn: jest.fn() } as unknown as StructuredLoggerService;

  return new ReviewAnalyticsFocusService(logger);
}

function evidence(
  overrides: Partial<RequirementsEvidenceReference> = {},
): RequirementsEvidenceReference {
  return {
    evidenceId: "evidence:payment-flow",
    sourceId: "tracker:SOVA-42",
    sourceKind: "tracker",
    evidenceKind: "tracker_description",
    evidenceRole: "requirement_source",
    label: "SOVA-42 · описание задачи",
    quote:
      "При ошибке PSP пользователь может повторить оплату, но повторного списания быть не должно.",
    href: "https://tracker.example.test/SOVA-42",
    deepLinkUrl: "https://tracker.example.test/SOVA-42#:~:text=PSP",
    ...overrides,
  };
}

function finding(
  overrides: Partial<RequirementsFinding> = {},
): RequirementsFinding {
  return {
    id: "review-item:payment-psp-retry",
    title: "Проверить повторную оплату после ошибки PSP",
    description:
      "Если обработка ошибки PSP неверная, пользователь может получить повторное списание, а компания — финансовые претензии и ручную обработку возвратов.",
    impact:
      "Ошибочная повторная оплата напрямую затрагивает деньги пользователя и ручную работу поддержки.",
    action:
      "QA должен начать с сценария повтора оплаты после ошибки PSP и сверить отсутствие повторного списания.",
    severity: "critical",
    sourceIds: ["tracker:SOVA-42"],
    evidenceRefs: [evidence()],
    ...overrides,
  };
}

function review(
  overrides: Partial<RequirementsReviewArtifact> = {},
): RequirementsReviewArtifact {
  return {
    taskSummary: {
      title: "Оплата подписки после ошибки PSP",
      goal: "Исключить повторное списание при ретрае оплаты.",
      scope: [],
      actors: ["Пользователь", "Поддержка"],
      systems: ["PSP", "Billing"],
      qaFocus: [],
      coverage: "Покрыть финансовые и интеграционные сценарии.",
    },
    taskSummaryPage: null,
    executiveSummary:
      "Критичный риск связан с повторной оплатой после ошибки PSP и финансовыми последствиями.",
    risks: [finding()],
    ambiguities: [],
    contradictions: [],
    gaps: [],
    dependencies: [],
    nonTestableAreas: [],
    criticalChecks: [],
    questions: [],
    ...overrides,
  };
}

function analysisResult(
  requirementsReview: RequirementsReviewArtifact | null,
): AnalysisResultArtifact {
  return {
    mode: AnalysisMode.RequirementsReview,
    sourceIndex: {
      primarySourceIds: ["tracker:SOVA-42"],
      usedSourceIds: ["tracker:SOVA-42"],
    },
    scopes: [
      {
        scopeId: "scope:SOVA-42",
        scopeIndex: 1,
        scopesTotal: 1,
        trackerKey: "SOVA-42",
        trackerReference: "SOVA-42",
        trackerTitle: "Оплата подписки после ошибки PSP",
        documentationCount: 0,
        sourceIndex: {
          primarySourceIds: ["tracker:SOVA-42"],
          usedSourceIds: ["tracker:SOVA-42"],
        },
        requirementsReview,
        testCases: null,
        documentation: null,
        aiOutboundAuditTrail: [],
        generatedAt: "2026-06-23T00:00:00.000Z",
      },
    ],
    requirementsReview,
    testCases: null,
    documentation: null,
    aiOutboundAuditTrail: [],
    generatedAt: "2026-06-23T00:00:00.000Z",
  };
}

function focusForTopIssue(
  input: Readonly<{ title: string; staleSourceIssueId?: string }>,
): ReviewAnalyticsFocus {
  return {
    title: "Главное",
    subtitle: "LLM-ranked top issues",
    fieldLabels: {
      summary: "Вывод",
      nextAction: "Следующий шаг",
      owner: "Владелец",
      decisionQuestion: "Вопрос",
      qaFocus: "QA focus",
      pmAnalystFocus: "PM/аналитик",
      businessImpact: "Бизнес-эффект",
      unlocks: "Что разблокирует",
      sourceIssues: "Связанные findings review",
      preventedFailure: "Что предотвращает",
      evidence: "Источники",
    },
    groups: [
      {
        id: "review-focus-group:qaStart",
        title: "С чего QA должен начать",
        subtitle: "Главные пункты",
        items: [
          {
            id: "review-focus:stale-llm-id",
            title: input.title,
            priority: "critical",
            priorityLabel: "Критично",
            riskZones: ["деньги"],
            summary: "Проверить финансовый сценарий.",
            nextAction: "Начать с проверки ретрая оплаты.",
            owner: "QA lead",
            qaFocus: "Начать с проверки ретрая оплаты.",
            pmAnalystFocus: "Подтвердить ожидаемое поведение.",
            businessImpact: "Снижает риск повторного списания.",
            preventedFailure: "Предотвращает повторное списание.",
            unlocks: ["Тест-дизайн"],
            sourceIssueIds: [input.staleSourceIssueId ?? "old-model-id"],
            sourceIssueTitles: [input.title],
            evidence: [
              {
                sourceId: "tracker:SOVA-42",
                label: "SOVA-42 · описание задачи",
                quote: "Повторного списания быть не должно.",
                url: "https://tracker.example.test/SOVA-42#:~:text=PSP",
              },
            ],
          },
        ],
      },
    ],
  };
}

describe("ReviewAnalyticsFocusService", () => {
  it("builds an evidence-backed risk focus item without changing the review artifact", () => {
    const service = createService();
    const sourceReview = review();

    const focus = service.build(sourceReview);

    expect(focus).not.toBeNull();
    expect(sourceReview).not.toHaveProperty("reviewAnalyticsFocus");
    expect(focus?.title).toBe("Risk-based фокус ревью");
    expect(focus?.groups[0]?.title).toBe("С чего QA должен начать");
    expect(focus?.groups[0]?.items[0]).toMatchObject({
      id: "review-focus:review-item:payment-psp-retry",
      priority: "critical",
      priorityLabel: "Критично",
      title: "Проверить повторную оплату после ошибки PSP",
      qaFocus:
        "QA должен начать с сценария повтора оплаты после ошибки PSP и сверить отсутствие повторного списания.",
      businessImpact:
        "Ошибочная повторная оплата напрямую затрагивает деньги пользователя и ручную работу поддержки.",
    });
    expect(focus?.groups[0]?.items[0]?.riskZones).toContain("деньги");
    expect(focus?.groups[0]?.items[0]?.evidence[0]).toMatchObject({
      sourceId: "tracker:SOVA-42",
      label: "SOVA-42 · описание задачи",
      url: "https://tracker.example.test/SOVA-42#:~:text=PSP",
    });
  });

  it("does not build the component when findings are not evidence-backed", () => {
    const service = createService();

    const focus = service.build(
      review({ risks: [finding({ evidenceRefs: [] })] }),
    );

    expect(focus).toBeNull();
  });

  it("keeps reviewAnalyticsFocus empty when the review has no LLM-ranked focus", () => {
    const service = createService();

    const decorated = service.decorateResult(analysisResult(review()));

    expect(decorated.reviewAnalyticsFocus).toBeNull();
    expect(decorated.requirementsReview?.reviewAnalyticsFocus).toBeNull();
    expect(decorated.scopes[0]?.reviewAnalyticsFocus).toBeNull();
  });

  it("derives taskSummary QA focus from an existing qaStart focus group instead of keeping generic chunk copy", () => {
    const service = createService();
    const genericReviewWithoutFocus = review({
      taskSummary: {
        ...review().taskSummary,
        qaFocus: [
          "Использовать findings и questions чанка как QA-сигнал уровня чанка.",
        ],
      },
    });
    const focus = service.build(genericReviewWithoutFocus);
    const genericReview = review({
      ...genericReviewWithoutFocus,
      reviewAnalyticsFocus: focus,
    });

    const decorated = service.decorateResult(analysisResult(genericReview));

    expect(decorated.requirementsReview?.taskSummary.qaFocus[0]).toBe(
      "QA должен начать с сценария повтора оплаты после ошибки PSP и сверить отсутствие повторного списания.",
    );
    expect(
      decorated.scopes[0]?.requirementsReview?.taskSummary.qaFocus.join(" "),
    ).not.toContain("QA-сигнал");
  });

  it("materializes backend top issues review from LLM focus without client-side filtering", () => {
    const service = createService();
    const topFinding = finding({ id: "review:stable:risk" });
    const secondaryFinding = finding({
      id: "review:stable:gap",
      title: "Уточнить текст ошибки в истории платежей",
      description:
        "Текст ошибки влияет на поддержку, но не является главным финансовым риском.",
      severity: "medium",
    });
    const decorated = service.decorateResult(
      analysisResult(
        review({
          risks: [topFinding],
          gaps: [secondaryFinding],
          reviewAnalyticsFocus: focusForTopIssue({
            title: topFinding.title,
            staleSourceIssueId: "review:old-id-before-stable-decoration",
          }),
        }),
      ),
    );

    expect(decorated.scopes[0]?.topIssuesRequirementsReview?.risks).toHaveLength(1);
    expect(decorated.scopes[0]?.topIssuesRequirementsReview?.risks[0]?.id).toBe(
      "review:stable:risk",
    );
    expect(decorated.scopes[0]?.topIssuesRequirementsReview?.gaps).toHaveLength(0);
    expect(decorated.topIssuesRequirementsReview?.risks).toHaveLength(1);
  });
});
