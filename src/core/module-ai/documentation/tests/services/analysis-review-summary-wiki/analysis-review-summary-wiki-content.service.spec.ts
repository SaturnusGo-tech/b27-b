import { AnalysisReviewSummaryWikiContentService } from "../../../services/analysis-review-summary-wiki/content/analysis-review-summary-wiki-content.service";
import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";

describe("AnalysisReviewSummaryWikiContentService", () => {
  it("renders a clean QA onboarding document without chunk ledger, actor dump, or duplicated finding text", () => {
    const service = new AnalysisReviewSummaryWikiContentService();
    const body = service.render({
      title: "PRODUCT-1: Агент ЖКХ. Разбор для QA",
      review: makeReview(),
      sourceReferences: [
        {
          sourceId: "tracker:PRODUCT-1",
          sourceType: "epic",
          title: "PRODUCT-1: Агент ЖКХ",
          href: "https://tracker.example/PRODUCT-1",
          summary: "Агент принимает показания счетчиков через чат.",
        },
      ],
    });

    expect(body).toContain("## Кратко о задаче");
    expect(body).toContain("## С чего начать проверку");
    expect(body).toContain("## Что может дорого стоить");
    expect(body).not.toContain("## Участники и роли");
    expect(body).not.toContain("Chunk ledger");
    expect(body).not.toContain("Чанк 1");
    expect(body).not.toContain("SOVA выполнила");
    expect(body).not.toContain("scope выглядит sparse");
    expect(body).not.toContain("— Sova QA");
    expect(body).toContain(
      "### Высокий приоритет: Core To-be: агент отправляет показания по правильной квартире",
    );
    expect(body).not.toContain(
      "Core To-be: агент отправляет показания по правильной квартире** (высокий приоритет) — Core To-be",
    );
    expect(body).toContain("**Что нужно сделать QA**");
    expect(body).toContain("**Какой сценарий проверяем**");
    expect(body).toContain("**Что важно проверить первым**");
    expect(body).not.toContain("| Вопрос | Ответ |");
    expect(body).not.toContain(" — ");
  });

  it("renders QA start checklist from reviewAnalyticsFocus before generic task summary focus", () => {
    const service = new AnalysisReviewSummaryWikiContentService();
    const body = service.render({
      title: "PRODUCT-1: Агент ЖКХ. Разбор для QA",
      review: {
        ...makeReview(),
        taskSummary: {
          ...makeReview().taskSummary,
          qaFocus: [
            "Использовать findings и questions чанка как QA-сигнал уровня чанка.",
          ],
        },
        reviewAnalyticsFocus: {
          title: "Risk-based фокус ревью",
          subtitle: "С чего начать проверку.",
          fieldLabels: {
            summary: "Вывод Sova",
            nextAction: "Следующий шаг",
            owner: "Владелец",
            decisionQuestion: "Вопрос к решению",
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
              subtitle: "Первые проверки с максимальной ценой пропуска.",
              items: [
                {
                  id: "review-focus:meter-flat-selection",
                  title: "Проверить отправку показаний по правильной квартире",
                  priority: "high",
                  priorityLabel: "Высокий",
                  riskZones: ["деньги", "регрессия"],
                  summary: "Есть риск отправить показания не по тому объекту.",
                  nextAction:
                    "Начать с E2E-сценария отправки показаний по квартире с несколькими объектами.",
                  owner: "QA lead",
                  qaFocus:
                    "Начать с E2E-сценария отправки показаний по квартире с несколькими объектами и сверить выбранный лицевой счёт.",
                  pmAnalystFocus: "Подтвердить правило выбора квартиры.",
                  businessImpact: "Снижает риск неверных начислений.",
                  preventedFailure:
                    "Предотвращает отправку данных по неверному объекту.",
                  unlocks: ["Уверенный тест-дизайн"],
                  sourceIssueIds: ["finding:meter-flat-selection"],
                  sourceIssueTitles: ["Проверить отправку показаний по правильной квартире"],
                  evidence: [],
                },
              ],
            },
          ],
        },
      },
      sourceReferences: [],
    });

    expect(body).toContain(
      "- [ ] Начать с E2E-сценария отправки показаний по квартире",
    );
    expect(body).not.toContain("- [ ] Использовать findings и questions чанка");
    expect(body).toContain("**Что важно проверить первым**");
  });

  it("does not leak internal chunk instructions or tracker task noise into QA brief", () => {
    const service = new AnalysisReviewSummaryWikiContentService();
    const body = service.render({
      title: "PRODUCT-2: Передача показаний. Разбор для QA",
      review: {
        ...makeReview(),
        taskSummary: {
          ...makeReview().taskSummary,
          goal: "Разработать evidence chunk и вернуть только доказанный review items по требованиям.",
          scope: [
            "tracker задачи, , , ; tracker задачи, , ,",
            "Передача показаний через чат",
          ],
          qaFocus: ["Проверить передачу показаний через чат."],
        },
        executiveSummary:
          "Analyze the chunk evidence and produce only grounded requirements-review items.",
      },
      sourceReferences: [],
    });

    expect(body).toContain("**Что нужно сделать QA**");
    expect(body).toContain("- [ ] Проверить передачу показаний через чат");
    expect(body).toContain("- Передача показаний через чат");
    expect(body).not.toMatch(
      /evidence chunk|evidence чанка|review items|tracker задачи|,\s*,|;\s*;/iu,
    );
  });
});

function makeReview(): RequirementsReviewArtifact {
  return {
    taskSummary: {
      title: "Агент ЖКХ",
      goal: "Нужно сделать агента ЖКХ, который принимает показания счетчиков через чат, определяет квартиру пользователя и отправляет данные без ручного поиска формы.",
      scope: [
        "Передача показаний воды, электричества и отопления",
        "Фото счетчика как способ ввода",
        "— Sova QA:",
        "Чанк 1: рассмотрено 3 источника; scope выглядит sparse",
      ],
      actors: ["Житель", "Агент ЖКХ", "Команда продукта"],
      systems: ["Мобильное приложение", "WebView", "customer-api"],
      qaFocus: [
        "Core E2E передачи показаний",
        "Проверить критичные сценарии, открытые вопросы, зависимости и нетестируемые зоны.",
      ],
      coverage:
        "SOVA выполнила разбор по 5 чанкам источников. Chunk ledger: 5 chunks, 0 failed, 0 degraded.",
    },
    taskSummaryPage: null,
    executiveSummary:
      "SOVA выполнила разбор большого scope по 5 чанкам. Чанк 1: scope выглядит sparse. Chunk ledger: 5 chunks, 0 failed.",
    risks: [
      {
        title:
          "Обязательная проверка: Core To-be: агент отправляет показания по правильной квартире",
        description:
          "Core To-be: агент отправляет показания по правильной квартире",
        impact:
          "Показания могут быть записаны на неверную квартиру и исказить начисления.",
        action:
          "Добавить проверку выбора квартиры перед отправкой показаний агентом.",
        severity: "high",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
    ambiguities: [],
    contradictions: [],
    gaps: [],
    dependencies: [],
    nonTestableAreas: [],
    criticalChecks: [],
    questions: [
      {
        question:
          "Как агент выбирает квартиру, если у пользователя их несколько?",
        rationale:
          "Без ответа QA не сможет проверить отправку показаний по правильному объекту.",
        sourceIds: ["tracker:PRODUCT-1"],
        evidenceRefs: [],
      },
    ],
  };
}
