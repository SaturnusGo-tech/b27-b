import { AnalysisDocumentationDecisionService } from "../../../services/analysis-documentation-decision/analysis-documentation-decision.service";
import { AnalysisDocumentationDraftService } from "../../../services/analysis-documentation-draft/analysis-documentation-draft.service";
import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";

describe("AnalysisDocumentationDraftService", () => {
  it("creates product documentation when scope has business rules and testable scenarios", () => {
    const service = createService();
    const draft = service.build({
      sessionId: "session-1",
      language: "ru",
      plan: makePlan("PRODUCT-1"),
      context: makeContext({
        key: "PRODUCT-1",
        title: "Новый сценарий оплаты заказа клиентом",
        description:
          "Клиент должен оплатить заказ банковской картой. После успешного платежа пользователь видит статус paid и получает уведомление. Acceptance criteria: проверить успешную оплату, ошибку платежа и повторную попытку. ".repeat(4),
      }),
      requirementsReview: makeReview(),
      testCases: makeTestCases(),
      titleOverride: null,
    });

    expect(draft.decision).toMatchObject({
      status: "product_documentation",
      shouldCreateWikiPage: true,
    });
    expect(draft.body).toContain("## Кратко");
    expect(draft.body).toContain("## Scope и границы");
    expect(draft.body).toContain("## Бизнес-правила");
    expect(draft.body).toContain("## QA и проверки");
    expect(draft.body).toContain("## Требует уточнения перед релизом");
    expect(draft.body).not.toContain("## Резюме Sova");
    expect(draft.body).not.toContain("## Audit metadata");
    expect(draft.body).not.toContain("## Риски и открытые вопросы");
    expect(draft.body).not.toContain("[high]");

    const businessRulesSection = sectionBetween(
      draft.body,
      "## Бизнес-правила",
      "## Данные, статусы и интеграции",
    );
    const clarificationSection = sectionBetween(
      draft.body,
      "## Требует уточнения перед релизом",
      "## Источники",
    );

    expect(businessRulesSection).not.toContain("Неоднозначность тарифа");
    expect(businessRulesSection).not.toContain("Не описана отмена платежа");
    expect(clarificationSection).toContain("Неоднозначность тарифа");
    expect(clarificationSection).toContain("Не описана отмена платежа");
  });

  it("returns a non-product decision draft for technical-only scope", () => {
    const service = createService();
    const draft = service.build({
      sessionId: "session-1",
      language: "ru",
      plan: makePlan("INFRA-1"),
      context: makeContext({
        key: "INFRA-1",
        title: "Refactor CI build pipeline",
        description:
          "Refactor docker build pipeline, update eslint config, refresh package-lock and retry timeout handling. No product behavior changes. ".repeat(6),
      }),
      requirementsReview: null,
      testCases: null,
      titleOverride: null,
    });

    expect(draft.decision).toMatchObject({
      status: "not_applicable",
      shouldCreateWikiPage: false,
    });
    expect(draft.body).toContain("Продуктовая Wiki-документация не требуется");
    expect(draft.body).toContain("Почему агент не должен публиковать");
  });

  it("requires human review when scope contains screenshots without extracted evidence", () => {
    const service = createService();
    const draft = service.build({
      sessionId: "session-1",
      language: "ru",
      plan: makePlan("UX-1"),
      context: makeContext({
        key: "UX-1",
        title: "Изменить экран заказа по макету",
        description: "",
        attachments: [
          {
            id: "screenshot-1",
            name: "order-flow.png",
            url: "https://tracker.example/attachments/order-flow.png",
            contentType: "image/png",
            size: 42_000,
          },
        ],
        evidenceSegments: [],
      }),
      requirementsReview: null,
      testCases: null,
      titleOverride: null,
    });

    expect(draft.decision).toMatchObject({
      status: "needs_human_review",
      shouldCreateWikiPage: false,
      reasonCode: "DOCUMENTATION_IMAGE_ONLY_CONTEXT",
    });
    expect(draft.body).toContain("изображений/скриншотов: 1");
    expect(draft.body).toContain("Требуется ручная проверка");
  });

  it("renders product documentation headings in English when the run language is English", () => {
    const service = createService();
    const draft = service.build({
      sessionId: "session-1",
      language: "en",
      plan: makePlan("PRODUCT-2"),
      context: makeContext({
        key: "PRODUCT-2",
        title: "New payment flow",
        description:
          "The customer must pay an order by card. After a successful payment the user sees the paid status and receives a notification. Acceptance criteria: verify successful payment, failed payment, and retry. ".repeat(4),
      }),
      requirementsReview: makeReview(),
      testCases: makeTestCases(),
      titleOverride: null,
    });

    expect(draft.decision.status).toBe("product_documentation");
    expect(draft.body).toContain("## Overview");
    expect(draft.body).toContain("## Scope And Boundaries");
    expect(draft.body).toContain("## Business Rules");
    expect(draft.body).toContain("## QA And Checks");
    expect(draft.body).toContain("## Requires Clarification Before Release");
    expect(draft.body).not.toContain("## Назначение");
  });
});

function sectionBetween(body: string, start: string, end: string): string {
  const startIndex = body.indexOf(start);
  const endIndex = body.indexOf(end, startIndex + start.length);

  if (startIndex === -1) return "";
  return body.slice(startIndex, endIndex === -1 ? undefined : endIndex);
}

function createService(): AnalysisDocumentationDraftService {
  return new AnalysisDocumentationDraftService(
    new AnalysisDocumentationDecisionService(),
  );
}

function makePlan(key: string): AnalysisScopePlan {
  return {
    scopeId: `scope:${key}`,
    scopeIndex: 1,
    scopesTotal: 1,
    root: {
      input: key,
      key,
      canonicalId: key,
      includeChildTasks: true,
      browserUrlBase: "https://tracker.example",
      kind: "issue",
      id: key,
      browserUrl: `https://tracker.example/${key}`,
    },
    documentationBindings: [],
  };
}

function makeContext(input: Readonly<{
  key: string;
  title: string;
  description: string;
  attachments?: SourceContext["trackerTasks"][number]["attachments"];
  evidenceSegments?: SourceContext["evidenceSegments"];
}>): SourceContext {
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks: [
      {
        sourceId: `tracker:${input.key}`,
        key: input.key,
        title: input.title,
        browserUrl: `https://tracker.example/${input.key}`,
        description: input.description,
        status: "Open",
        priority: "medium",
        issueType: "task",
        tags: [],
        parentKey: null,
        epicKey: null,
        links: [],
        comments: [],
        historySignals: [],
        attachments: input.attachments ?? [],
        createdAt: null,
        updatedAt: null,
      },
    ],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments: input.evidenceSegments ?? [
      {
        evidenceId: "ev-1",
        sourceId: `tracker:${input.key}`,
        sourceKind: "tracker" as never,
        evidenceKind: "tracker_description",
        label: `${input.key} · описание задачи`,
        quote: input.description.slice(0, 700),
        href: `https://tracker.example/${input.key}`,
      },
      {
        evidenceId: "ev-2",
        sourceId: `tracker:${input.key}`,
        sourceKind: "tracker" as never,
        evidenceKind: "tracker_title",
        label: `${input.key} · заголовок задачи`,
        quote: input.title,
        href: `https://tracker.example/${input.key}`,
      },
    ],
    sourceIndex: {
      primarySourceIds: [`tracker:${input.key}`],
      usedSourceIds: [`tracker:${input.key}`],
    },
    warnings: [],
    aiContextText: input.description,
    assembledAt: "2026-06-06T00:00:00.000Z",
  };
}

function makeReview(): RequirementsReviewArtifact {
  return {
    taskSummary: {
      title: "Оплата заказа картой",
      goal: "Добавить сценарий оплаты заказа картой с обновлением статуса.",
      scope: ["Оплата заказа", "Обновление статуса", "Уведомление клиента"],
      actors: ["Клиент"],
      systems: ["Платежный провайдер"],
      qaFocus: ["Проверить успешный платеж и переход заказа в paid."],
      coverage: "Разбор опирается на задачу PRODUCT-1.",
    },
    taskSummaryPage: null,
    executiveSummary:
      "Изменение добавляет пользовательский сценарий оплаты заказа картой с обновлением статуса и уведомлением клиента.",
    risks: [
      {
        title: "Платёж может остаться в подвешенном состоянии",
        description:
          "Если провайдер вернул промежуточный статус, нужно понимать, какой статус заказа показывать пользователю.",
        impact:
          "Пользователь и поддержка могут видеть неопределённый статус заказа после оплаты.",
        action:
          "Зафиксировать правило отображения и обработки промежуточных статусов провайдера.",
        severity: "high",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
    ambiguities: [
      {
        title: "Неоднозначность тарифа",
        description:
          "В постановке не указано, зависит ли комиссия от выбранной карты или способа оплаты.",
        impact:
          "QA не сможет проверить расчёт итоговой суммы для разных способов оплаты.",
        action:
          "Уточнить правила комиссии по карте и способу оплаты до разработки тестов.",
        severity: "medium",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
    contradictions: [],
    gaps: [
      {
        title: "Не описана отмена платежа",
        description:
          "Нет правила, что происходит с заказом, если клиент начал оплату и отменил её на стороне провайдера.",
        impact:
          "Отмена платежа может привести к неверному статусу заказа или повторной оплате.",
        action:
          "Описать ожидаемый статус заказа и пользовательское сообщение при отмене платежа.",
        severity: "medium",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
    dependencies: [
      {
        title: "Платежный провайдер",
        description:
          "Сценарий зависит от ответа платежного провайдера и корректного обновления статуса заказа.",
        impact:
          "Интеграционная задержка или ошибка провайдера может нарушить финализацию заказа.",
        action:
          "Согласовать контракт статусов провайдера и обработку ошибок обновления заказа.",
        severity: "medium",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
    nonTestableAreas: [],
    criticalChecks: [
      {
        title: "Статус после успешной оплаты",
        description:
          "После успешного платежа заказ должен перейти в paid, а пользователь должен получить уведомление.",
        impact:
          "Без проверки статуса и уведомления успешная оплата может выглядеть незавершённой.",
        action:
          "Добавить обязательный тест успешной оплаты со статусом paid и уведомлением пользователя.",
        severity: "high",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
    questions: [
      {
        question: "Нужно ли отправлять повторное уведомление после retry?",
        rationale:
          "Без ответа нельзя зафиксировать ожидаемое поведение повторной попытки оплаты.",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
  };
}

function makeTestCases(): TestCasesArtifact {
  return {
    cases: [
      {
        id: "TC-001",
        title: "Успешная оплата заказа картой",
        objective:
          "Проверить, что клиент может оплатить заказ и увидеть статус paid.",
        preconditions: ["Создан заказ в статусе new"],
        steps: [
          {
            action: "Клиент вводит валидные данные карты и подтверждает платеж",
            expectedResult:
              "Платеж успешен, заказ переходит в paid, клиент получает уведомление",
          },
        ],
        priority: "high",
        testType: "functional",
        sourceIds: ["tracker:PRODUCT-1"],
      },
    ],
  };
}
