import { RequirementsReviewQaFocusGeneratorService } from "../../../services/requirements-review-qa-focus-generator/requirements-review-qa-focus-generator.service";
import type { RequirementsEvidenceReference } from "../../../types/requirements-evidence/requirements-evidence.types";
import type {
  RequirementsFinding,
  RequirementsReviewArtifact,
} from "../../../types/requirements-review/requirements-review.types";

function evidence(
  overrides: Partial<RequirementsEvidenceReference> = {},
): RequirementsEvidenceReference {
  return {
    evidenceId: "evidence:payment-retry",
    sourceId: "tracker:SOVA-42",
    sourceKind: "tracker",
    evidenceKind: "tracker_description",
    evidenceRole: "requirement_source",
    label: "SOVA-42 · описание",
    quote:
      "При ошибке PSP пользователь может повторить оплату, но повторного списания быть не должно.",
    href: "https://tracker.example.test/SOVA-42",
    deepLinkUrl: "https://tracker.example.test/SOVA-42#:~:text=PSP",
    ...overrides,
  };
}

function finding(overrides: Partial<RequirementsFinding> = {}): RequirementsFinding {
  return {
    id: "finding:risks:1",
    title: "Повторная оплата после ошибки PSP",
    description:
      "В требованиях не зафиксировано, как пользователь повторяет оплату после ошибки PSP без риска повторного списания.",
    impact:
      "Ошибка в этом сценарии затрагивает деньги пользователя, возвраты и ручную работу поддержки.",
    action:
      "QA должен начать с негативного сценария ошибки PSP, ретрая оплаты и сверки отсутствия повторного списания.",
    severity: "critical",
    sourceIds: ["tracker:SOVA-42"],
    evidenceRefs: [evidence()],
    ...overrides,
  };
}

function review(overrides: Partial<RequirementsReviewArtifact> = {}): RequirementsReviewArtifact {
  return {
    taskSummary: {
      title: "Оплата после ошибки PSP",
      goal: "Проверить деньги и ретраи оплаты.",
      scope: ["Оплата подписки"],
      actors: ["Пользователь"],
      systems: ["PSP", "Billing"],
      qaFocus: ["Проверить оплату."],
      coverage: "Покрыть негативные платежные сценарии.",
    },
    taskSummaryPage: null,
    executiveSummary: "Есть критичный риск повторного списания.",
    risks: [finding()],
    ambiguities: [],
    contradictions: [],
    gaps: [],
    dependencies: [],
    nonTestableAreas: [],
    criticalChecks: [],
    questions: [
      {
        id: "question:1",
        question: "Какой статус заказа ставить после ошибки PSP?",
        rationale:
          "Без статуса заказа QA не сможет определить expected result для ретрая.",
        sourceIds: ["tracker:SOVA-42"],
        evidenceRefs: [evidence()],
      },
    ],
    reviewAnalyticsFocus: null,
    ...overrides,
  };
}

function target() {
  return {
    canStructuredOutput: true,
    model: "gpt-5.5",
    canonicalModel: "gpt-5.5",
    provider: "external",
    role: "requirements_review_qa_focus",
  } as never;
}

type StructuredRequestProbe = Readonly<{
  schemaName: string;
  prompt: string;
}>;

type StructuredResponseProbe = Readonly<{
  output: unknown;
  outboundAudit: Readonly<{ provider: string }>;
}>;

function createService(
  output: unknown,
  options: Partial<{ enabled: boolean }> = {},
) {
  const client = {
    createStructuredObjectWithTarget: jest.fn<
      Promise<StructuredResponseProbe>,
      [StructuredRequestProbe, unknown]
    >(async () => ({
      output,
      outboundAudit: { provider: "test" },
    })),
  };
  const targetResolver = {
    resolveCandidates: jest.fn(() => [target()]),
  };
  const service = new RequirementsReviewQaFocusGeneratorService(
    {
      requirementsReview: {
        qaFocusLlmEnabled: options.enabled ?? true,
        qaFocusLlmMaxPromptChars: 90_000,
      },
    } as never,
    client as never,
    targetResolver as never,
    { warn: jest.fn() } as never,
  );

  return { service, client, targetResolver };
}

describe("RequirementsReviewQaFocusGeneratorService", () => {
  it("generates a post-acceptance LLM QA focus from linked accepted review items", async () => {
    const { service, client, targetResolver } = createService({
      summary:
        "Начать нужно с денег и состояния заказа, потому что это самый дорогой риск.",
      qaStartHere: [
        {
          title: "Начать с ретрая оплаты после ошибки PSP",
          whyFirst:
            "Этот сценарий связан с деньгами пользователя и критичным accepted finding.",
          concreteAction:
            "Проверить ошибку PSP, повтор оплаты, отсутствие повторного списания и итоговый статус заказа.",
          linkedFindingIds: ["finding:risks:1"],
          linkedQuestionIds: ["question:1"],
          evidenceIds: ["evidence:payment-retry"],
        },
      ],
      testDesignFocus: [],
      clarificationBlockers: [],
      releaseRiskFocus: [],
    });

    const result = await service.generate(review(), "ru", {
      mode: "external",
      modelId: "auto",
    });

    expect(targetResolver.resolveCandidates).toHaveBeenCalledWith(
      "requirements_review_qa_focus",
      { mode: "external", modelId: "auto" },
    );
    expect(client.createStructuredObjectWithTarget).toHaveBeenCalledTimes(1);
    const request = client.createStructuredObjectWithTarget.mock.calls[0]?.[0];
    expect(request?.schemaName).toBe("requirements_review_qa_focus");
    expect(request?.prompt).toContain("ACCEPTED_REVIEW_COMPACT");
    expect(result.focus?.groups[0]).toMatchObject({
      id: "review-focus-group:qaStart",
      title: "С чего QA должен начать",
    });
    expect(result.focus?.groups[0]?.items[0]).toMatchObject({
      title: "Начать с ретрая оплаты после ошибки PSP",
      priority: "critical",
      qaFocus:
        "Проверить ошибку PSP, повтор оплаты, отсутствие повторного списания и итоговый статус заказа.",
      evidence: [
        {
          sourceId: "tracker:SOVA-42",
          label: "SOVA-42 · описание",
          url: "https://tracker.example.test/SOVA-42#:~:text=PSP",
        },
      ],
    });
    expect(result.outboundAudit).toEqual({ provider: "test" });
  });

  it("rejects LLM focus items that invent links or evidence without building a fake focus", async () => {
    const { service } = createService({
      summary: "Невалидный focus.",
      qaStartHere: [
        {
          title: "Новый риск без accepted item",
          whyFirst: "LLM не имеет права добавлять этот пункт.",
          concreteAction: "Не должно попасть в UI.",
          linkedFindingIds: ["finding:missing"],
          linkedQuestionIds: [],
          evidenceIds: ["evidence:invented"],
        },
      ],
      testDesignFocus: [],
      clarificationBlockers: [],
      releaseRiskFocus: [],
    });

    const result = await service.generate(review(), "ru", {
      mode: "external",
      modelId: "auto",
    });

    expect(result.focus).toBeNull();
    expect(result.outboundAudit).toEqual({ provider: "test" });
  });

  it("does not call LLM when the feature flag is disabled", async () => {
    const { service, client } = createService(
      {
        summary: "Не используется.",
        qaStartHere: [],
        testDesignFocus: [],
        clarificationBlockers: [],
        releaseRiskFocus: [],
      },
      { enabled: false },
    );

    const result = await service.generate(review(), "ru", {
      mode: "external",
      modelId: "auto",
    });

    expect(result.focus).toBeNull();
    expect(client.createStructuredObjectWithTarget).not.toHaveBeenCalled();
  });
});
