import { TestCasesCoveragePlanService } from "../../../services/test-cases-generator/coverage-plan/test-cases-coverage-plan.service";
import type { RequirementsReviewArtifact } from "../../../types/requirements-review/requirements-review.types";
import type { TestCasesTmsKnowledgeProfile } from "../../../types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";

describe("TestCasesCoveragePlanService", () => {
  it("builds human QA coverage items from accepted review, QA focus and TMS references", () => {
    const service = new TestCasesCoveragePlanService();

    const plan = service.build(makeContext(), makeReview(), makeTmsKnowledge(), "ru");

    expect(plan.coverageItems.length).toBeGreaterThan(0);
    expect(plan.coverageItems[0]).toMatchObject({
      priority: "high",
      sourceIds: ["tracker:EXAMPLE-1"],
      reviewRefs: expect.arrayContaining(["risk:payment-timeout"]),
      qaFocusRefs: expect.arrayContaining(["qa-start-payment-timeout"]),
      evidenceIds: expect.arrayContaining(["evidence:payment-timeout"]),
      tmsKnowledgeExampleIds: expect.arrayContaining(["mobile:payment-case"]),
      productGroupHint: "ЖКХ",
      regressionCandidate: true,
    });
  });
});

function makeReview(): RequirementsReviewArtifact {
  return {
    taskSummary: {
      title: "Оплата счёта ЖКХ",
      goal: "Проверить оформление оплаты",
      scope: ["Мобильное приложение", "ЖКХ"],
      actors: ["Житель"],
      systems: ["Мобильное приложение", "PSP"],
      qaFocus: ["Начать с отказа PSP при оплате счёта"],
      coverage: "risk-based",
    },
    taskSummaryPage: null,
    executiveSummary: "Есть риск неопределённого поведения при таймауте оплаты.",
    risks: [
      {
        id: "risk:payment-timeout",
        title: "Не определён результат оплаты при таймауте PSP",
        description: "Пользователь оплачивает счёт ЖКХ, но PSP возвращает таймаут.",
        impact: "QA не сможет доказать отсутствие повторного списания.",
        action: "Покрыть сценарий оплаты счёта ЖКХ при таймауте PSP и проверить статус счёта после возврата в приложение.",
        severity: "high",
        sourceIds: ["tracker:EXAMPLE-1"],
        evidenceRefs: [
          {
            evidenceId: "evidence:payment-timeout",
            sourceId: "tracker:EXAMPLE-1",
            sourceKind: "tracker",
            evidenceKind: "tracker_description",
            evidenceRole: "requirement_source",
            quote: "При оплате счёта возможен таймаут PSP.",
            label: "Описание",
            href: "https://issues.example.org/EXAMPLE-1",
            deepLinkUrl: null,
          },
        ],
      },
    ],
    ambiguities: [],
    contradictions: [],
    gaps: [],
    dependencies: [],
    nonTestableAreas: [],
    criticalChecks: [],
    questions: [],
    reviewAnalyticsFocus: {
      title: "QA focus",
      subtitle: "Risk-based",
      fieldLabels: {
        summary: "Суть",
        nextAction: "Следующий шаг",
        owner: "Владелец",
        decisionQuestion: "Вопрос к решению",
        qaFocus: "Что делать QA",
        pmAnalystFocus: "Что уточнить",
        businessImpact: "Влияние",
        unlocks: "Что разблокирует",
        sourceIssues: "Связанные findings review",
        preventedFailure: "Что предотвращаем",
        evidence: "Evidence",
      },
      groups: [
        {
          id: "qaStart",
          title: "С чего начать",
          subtitle: "High risk",
          items: [
            {
              id: "qa-start-payment-timeout",
              title: "Начать с оплаты счёта ЖКХ при таймауте PSP",
              priority: "high",
              priorityLabel: "High",
              riskZones: ["payment", "release"],
              summary: "Таймаут PSP влияет на статус счёта ЖКХ.",
              nextAction: "Проверить сценарий таймаута PSP.",
              owner: "QA lead",
              qaFocus: "Начать с сценария таймаута PSP и проверить наблюдаемый статус в мобильном приложении.",
              pmAnalystFocus: "Уточнить статус после таймаута.",
              businessImpact: "Риск повторного списания или ложного статуса оплаты.",
              preventedFailure: "Двойное списание.",
              unlocks: ["Регресс-покрытие оплаты"],
              sourceIssueIds: ["finding:risks:1"],
              sourceIssueTitles: ["Начать с оплаты счёта ЖКХ при таймауте PSP"],
              evidence: [
                {
                  sourceId: "tracker:EXAMPLE-1",
                  label: "Описание",
                  quote: "При оплате счёта возможен таймаут PSP.",
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

function makeTmsKnowledge(): TestCasesTmsKnowledgeProfile {
  return {
    version: "tms-knowledge-v1",
    purpose: "read-only",
    productSignals: ["жкх", "оплата"],
    sources: [
      {
        label: "mobile",
        projectId: "curly-example-explore",
        workspace: "example_exploring",
        webUrl: "https://qa.example.org/tms/projects/curly-example-explore/testcases",
      },
    ],
    fetchedCasesCount: 1,
    matchedExamplesCount: 1,
    styleGuide: {
      titlePatterns: ["Дом. Оплата – Счёт ЖКХ – успешная оплата"],
      commonPreconditions: ["Пользователь авторизован в мобильном приложении."],
      stepActionSamples: ["Перейти в раздел Дом"],
      expectedResultSamples: ["Отображается список счетов ЖКХ"],
      vocabulary: ["жкх", "счёт"],
    },
    examples: [
      {
        exampleId: "mobile:payment-case",
        sourceLabel: "mobile",
        projectId: "curly-example-explore",
        webUrl: "https://qa.example.org/tms/projects/curly-example-explore/testcases",
        score: 8,
        matchedSignals: ["жкх", "оплата"],
        title: "Дом. Оплата – Счёт ЖКХ – успешная оплата",
        description: "Пример структуры оплаты счёта.",
        preconditions: ["Пользователь авторизован в мобильном приложении."],
        steps: [
          {
            action: "Перейти в раздел Дом",
            expectedResult: "Отображается список счетов ЖКХ",
          },
        ],
      },
    ],
  };
}

function makeContext(): SourceContext {
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks: [
      {
        sourceId: "tracker:EXAMPLE-1",
        key: "EXAMPLE-1",
        title: "Оплата счёта ЖКХ",
        browserUrl: "https://issues.example.org/EXAMPLE-1",
        description: "При оплате счёта возможен таймаут PSP.",
        status: "Open",
        priority: null,
        issueType: "Epic",
        tags: ["ЖКХ"],
        parentKey: null,
        epicKey: null,
        links: [],
        comments: [],
        attachments: [],
        historySignals: [],
        createdAt: null,
        updatedAt: null,
      },
    ],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments: [
      {
        evidenceId: "evidence:payment-timeout",
        sourceId: "tracker:EXAMPLE-1",
        sourceKind: "tracker",
        evidenceKind: "tracker_description",
        label: "Описание",
        quote: "При оплате счёта возможен таймаут PSP.",
        href: "https://issues.example.org/EXAMPLE-1",
      },
    ],
    sourceIndex: {
      primarySourceIds: ["tracker:EXAMPLE-1"],
      usedSourceIds: ["tracker:EXAMPLE-1"],
    },
    warnings: [],
    aiContextText: "Оплата счёта ЖКХ. Таймаут PSP.",
    assembledAt: "2026-06-24T00:00:00.000Z",
  };
}
