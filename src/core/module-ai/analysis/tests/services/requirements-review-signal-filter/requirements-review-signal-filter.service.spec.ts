import { RequirementsReviewSignalFilterService } from "../../../services/requirements-review-signal-filter/requirements-review-signal-filter.service";
import type { RequirementsEvidenceReference } from "../../../types/requirements-evidence/requirements-evidence.types";
import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../../types/requirements-review/requirements-review.types";

describe("RequirementsReviewSignalFilterService", () => {
  const service = new RequirementsReviewSignalFilterService();

  it("drops findings and questions without evidence refs", () => {
    const refined = service.refine(
      review({
        risks: [
          finding({
            title: "Не описан expected result",
            description: "Без expected result QA не может проверить сценарий.",
            evidenceRefs: [],
            sourceIds: [],
          }),
        ],
        questions: [
          question({
            question: "Какой expected result?",
            rationale: "Нужен ответ для тест-дизайна.",
            evidenceRefs: [],
            sourceIds: [],
          }),
        ],
      }),
    );

    expect(refined.risks).toHaveLength(0);
    expect(refined.questions).toHaveLength(0);
  });

  it("drops comment-only QA logistics about stand, revision and merge revert", () => {
    const artifact = review({
      risks: [
        finding({
          title: "После статуса можно тестировать на проде был merge revert исходного коммита",
          description: "Перед QA нужно подтвердить актуальную ревизию и стенд.",
          severity: "high",
          evidenceRefs: [
            evidence({
              quote: "Можно тестировать на проде. Был merge revert исходного коммита.",
            }),
          ],
        }),
      ],
      questions: [
        question({
          question: "Какую ревизию и стенд использовать перед QA?",
          rationale: "В комментарии обсуждается актуальная сборка для проверки.",
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.risks).toHaveLength(0);
    expect(refined.questions).toHaveLength(0);
  });

  it("drops transient endpoint failures when they are only QA-environment noise", () => {
    const artifact = review({
      risks: [
        finding({
          title: "Авторизация падает 500 на endpoint",
          description: "Это может заблокировать вход перед проверкой ЖК и требует отделения от scope или фикса до приемки.",
          severity: "critical",
          evidenceRefs: [
            evidence({
              quote: "На стенде авторизация падает 500, перед проверкой нужно починить ручку.",
            }),
          ],
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.risks).toHaveLength(0);
  });

  it("keeps comment evidence when it changes product behavior or testability", () => {
    const artifact = review({
      ambiguities: [
        finding({
          title: "Не определено действие кнопки Хорошо",
          description: "В комментариях обсуждается, должна ли кнопка закрывать баннер или вести на новость УК. Без этого QA не может проверить пользовательский сценарий.",
          severity: "high",
          evidenceRefs: [
            evidence({
              quote: "По кнопке Хорошо должен быть переход на новость УК, либо только закрытие баннера.",
            }),
          ],
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.ambiguities).toHaveLength(1);
    expect(refined.ambiguities[0]?.severity).toBe("high");
  });

  it("drops VLM observations that only describe example screenshots as product conflicts", () => {
    const artifact = review({
      contradictions: [
        finding({
          title: "В сценариях фотосчетчика ответ бота утверждает, что на фото нет счетчиков",
          description: "Вложение визуально содержит водяной счетчик и конфликтует с ожидаемой классификацией изображения.",
          severity: "high",
          evidenceRefs: [
            evidence({
              evidenceKind: "visual_observation",
              label: "Скриншот приложения",
              quote: "На фото виден пример изображения водяного счетчика.",
            }),
          ],
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.contradictions).toHaveLength(0);
  });

  it("drops known implementation defects from comments instead of duplicating them as requirements risks", () => {
    const artifact = review({
      risks: [
        finding({
          title: "Агент может показывать несуществующие заявки и пропуска",
          description: "Это уже зафиксировано в комментариях как дефект текущей реализации.",
          severity: "high",
          evidenceRefs: [
            evidence({
              quote: "Агент показывает несуществующие заявки и пропуска.",
            }),
          ],
        }),
        finding({
          title: "Пользовательский поток фотосчетчика завершается API Stream Error",
          description: "В комментарии описана видимая техническая ошибка текущего чат-бота.",
          severity: "critical",
          evidenceRefs: [
            evidence({
              quote: "При загрузке фото счетчика видим API Stream Error.",
            }),
          ],
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.risks).toHaveLength(0);
  });

  it("keeps requirements gaps about acceptance criteria and expected results", () => {
    const artifact = review({
      nonTestableAreas: [
        finding({
          title: "Не зафиксированы критерии готовности и формат итогового артефакта",
          description: "Без критериев готовности QA не может понять, какой результат должен считаться принятым.",
          severity: "high",
        }),
        finding({
          title: "Примеры не привязаны к ожидаемым результатам обработки",
          description: "Корпус фраз нельзя объективно верифицировать без expected result для каждого примера.",
          severity: "high",
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.nonTestableAreas).toHaveLength(2);
  });

  it("does not keep business-critical implementation noise without a requirement anchor", () => {
    const artifact = review({
      risks: [
        finding({
          title: "Текущий бот уже отдал чужие данные",
          description: "Комментарий описывает уже найденный дефект текущей реализации, но не формулирует пробел постановки.",
          severity: "critical",
          evidenceRefs: [
            evidence({
              evidenceRole: "known_defect",
              quote: "Уже найден баг: бот отдал чужие данные.",
            }),
          ],
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.risks).toHaveLength(0);
  });

  it("caps low-value review volume after filtering", () => {
    const artifact = review({
      gaps: Array.from({ length: 80 }, (_, index) =>
        finding({
          title: `Не описан expected result ${index + 1}`,
          description: "Без expected result QA не может проверить сценарий.",
          severity: index < 3 ? "critical" : "medium",
          evidenceRefs: [
            evidence({
              evidenceId: `evidence:sovaqa-1-description-${index + 1}`,
              evidenceKind: "tracker_description",
              evidenceRole: "requirement_source",
              sourceId: "tracker:SOVAQA-1:description",
              quote: "В описании есть сценарий, но не указан expected result.",
            }),
          ],
        }),
      ),
    });

    const refined = service.refine(artifact);

    expect(refined.gaps.length).toBeLessThanOrEqual(9);
    expect(refined.gaps[0]?.severity).toBe("critical");
  });


  it("keeps comment evidence when it exposes user data or access risk", () => {
    const artifact = review({
      risks: [
        finding({
          title: "После смены SOVA ID ассистент отдает помещение предыдущего аккаунта",
          description: "Комментарий указывает на риск доступа к чужим данным и неверного определения квартиры.",
          severity: "critical",
          evidenceRefs: [
            evidence({
              quote: "После смены SOVA ID ассистент отдает помещение предыдущего аккаунта.",
            }),
          ],
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.risks).toHaveLength(1);
    expect(refined.risks[0]?.severity).toBe("critical");
  });

  it("drops comment-heavy technical findings that are not business critical", () => {
    const artifact = review({
      criticalChecks: [
        finding({
          title: "Проверить готовность деплоя перед приемкой",
          description: "Комментарий говорит, что сборка еще не выложена на стенд, но описание задачи не меняется.",
          severity: "critical",
          evidenceRefs: [
            evidence({
              quote: "Деплой еще не доехал до QA стенда.",
            }),
            evidence({
              quote: "Сборка будет позже.",
            }),
          ],
        }),
      ],
    });

    const refined = service.refine(artifact);

    expect(refined.criticalChecks).toHaveLength(0);
  });
});

function review(
  overrides: Partial<RequirementsReviewArtifact> = {},
): RequirementsReviewArtifact {
  return {
    taskSummary: {
      title: "Разбор требований",
      goal: "Проверить scope.",
      scope: ["Scope"],
      actors: [],
      systems: [],
      qaFocus: ["Проверить риски."],
      coverage: "Покрытие по источникам.",
    },
    taskSummaryPage: null,
    executiveSummary: "Review",
    risks: [],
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

function finding(
  overrides: Partial<RequirementsFinding> = {},
): RequirementsFinding {
  return {
    title: "Finding",
    description: "Description",
    impact: "Impact",
    action: "Action",
    severity: "medium",
    sourceIds: ["tracker:SOVAQA-1"],
    evidenceRefs: [evidence()],
    ...overrides,
  };
}

function question(
  overrides: Partial<RequirementsQuestion> = {},
): RequirementsQuestion {
  return {
    question: "Question",
    rationale: "Rationale",
    sourceIds: ["tracker:SOVAQA-1"],
    evidenceRefs: [evidence()],
    ...overrides,
  };
}

function evidence(
  overrides: Partial<RequirementsEvidenceReference> = {},
): RequirementsEvidenceReference {
  return {
    evidenceId: "evidence:sovaqa-1-comment-1",
    sourceId: "tracker:SOVAQA-1:comment:1",
    sourceKind: "tracker",
    evidenceKind: "tracker_comment",
    label: "Комментарий 1",
    quote: "Комментарий",
    href: "https://issues.example.org/SOVAQA-1#comment-1",
    deepLinkUrl: "https://issues.example.org/SOVAQA-1#comment-1",
    evidenceRole: "clarification",
    ...overrides,
  };
}
