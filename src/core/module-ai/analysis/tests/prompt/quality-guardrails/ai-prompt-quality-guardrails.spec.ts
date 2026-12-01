import { buildRequirementsReviewPrompt } from "../../../prompt/requirements-review/requirements-review.prompt";
import { buildTestCasesPrompt } from "../../../prompt/test-cases/test-cases.prompt";
import { AiExternalAcceptanceService } from "../../../services/ai-external-acceptance/ai-external-acceptance.service";
import type {
  AiModelTarget,
  AiStructuredOutputRequest,
} from "../../../types/ai-completions/ai-completions.types";
import type { SourceContext } from "../../../../context/types/source-context/source-context.types";
import { ANALYSIS_TEMPLATE_DEFINITIONS } from "../../../../templates/constants/analysis-template-catalog/analysis-template-catalog.constants";
import type { AnalysisTemplatePromptContext } from "../../../../templates/types/analysis-template-topology/analysis-template-topology.types";
import { ExternalSourceError } from "../../../../../../shared/errors/exceptions/external-source/external-source.error";

describe("AI prompt quality guardrails", () => {
  it("requires source-backed, impact-focused requirements findings instead of problem hunting", () => {
    const prompt = buildRequirementsReviewPrompt(sourceContext(), promptContext());

    expect(prompt).toContain("Пустой массив в разделе лучше");
    expect(prompt).toContain("прямой источник в evidence");
    expect(prompt).toContain("Не пиши проблемы ради проблем");
    expect(prompt).toContain("не меняют реализацию, приемку или тест-дизайн");
    expect(prompt).toContain("Questions формулируй только там");
  });

  it("keeps template focus from becoming a requirement to fill every category", () => {
    const prompt = buildRequirementsReviewPrompt(sourceContext(), promptContext());

    expect(prompt).toContain("задаёт фокус отбора");
    expect(prompt).toContain("не обязанность заполнить все категории");
    expect(prompt).toContain("не создавай искусственные проблемы");
  });

  it("pushes test generation toward compact source-backed coverage", () => {
    const prompt = buildTestCasesPrompt(sourceContext(), null, promptContext());

    expect(prompt).toContain("компактное полезное покрытие");
    expect(prompt).toContain("Лучше меньше сильных кейсов");
    expect(prompt).toContain("Не выдумывай UI-элементы");
    expect(prompt).toContain("минимальный source-backed smoke/acceptance case");
    expect(prompt).toContain("новое покрытие");
  });

  it("does not ask external acceptance to find extra issues at any cost", () => {
    const service = new AiExternalAcceptanceService(
      {} as never,
      {} as never,
      {} as never,
      { warn: jest.fn() } as never,
    ) as unknown as {
      buildAcceptancePrompt(prompt: string, schemaName: string): string;
    };

    const prompt = service.buildAcceptancePrompt("PRIMARY_PROMPT", "requirements_review");

    expect(prompt).toContain("не поиск дополнительных проблем любой ценой");
    expect(prompt).toContain("прямой источник, практическое влияние, конкретное действие");
    expect(prompt).toContain("без искусственного расширения");
  });

  it("does not fail the run when external acceptance has no robot access", async () => {
    const target = externalAcceptanceTarget();
    const service = new AiExternalAcceptanceService(
      {
        ai: {
          externalAcceptanceMaxPromptChars: 260_000,
          externalAcceptanceRequired: true,
          externalAcceptanceSkipOversizedPrompt: true,
        },
      } as never,
      {
        createStructuredObjectWithTarget: jest.fn(async () => {
          throw new ExternalSourceError(
            "AI_COMPLETION_REJECTED",
            "AI provider rejected the analysis request",
            {
              status: 403,
              model: target.model,
              mode: target.provider,
              upstreamBodyPreview:
                '{"error":"user \\"robot-sova-agent\\" does not have access to external models"}',
            },
          );
        }),
      } as never,
      {
        resolveExternalAcceptanceTarget: () => target,
      } as never,
      { warn: jest.fn() } as never,
    );

    await expect(service.accept(acceptanceRequest())).resolves.toBeNull();
  });
});

function sourceContext(): SourceContext {
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks: [],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments: [],
    sourceIndex: {
      primarySourceIds: ["tracker:TASK-1"],
      usedSourceIds: ["tracker:TASK-1"],
    },
    warnings: [],
    aiContextText: [
      "[EVIDENCE_SEGMENT]",
      "evidenceId: evidence:task-title",
      "sourceId: tracker:TASK-1",
      "text: Пользователь может повторно оплатить заказ после отмены.",
    ].join("\n"),
    assembledAt: "2026-06-04T00:00:00.000Z",
  };
}

function promptContext(): AnalysisTemplatePromptContext {
  const template = ANALYSIS_TEMPLATE_DEFINITIONS.find(
    (definition) => definition.code === "standard_product_review",
  );

  if (!template) {
    throw new Error("Test template is missing");
  }

  return {
    template,
    topology: {
      scopeId: "scope:TASK-1",
      scopeIndex: 1,
      scopesTotal: 1,
      includeChildTasks: false,
      trackerTaskCount: 1,
      documentationCount: 0,
      hasDocumentation: false,
      hasTrackerMisses: false,
      hasTrackerWarnings: false,
    },
    language: "ru",
  };
}

function acceptanceRequest(): AiStructuredOutputRequest {
  return {
    schemaName: "requirements_review",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
    },
    prompt: "PRIMARY_PROMPT",
    modelSelection: { mode: "external", modelId: "external:auto" },
  };
}

function externalAcceptanceTarget(): AiModelTarget {
  return {
    provider: "external",
    role: "external_acceptance",
    model: "gpt-5.5",
    canonicalModel: "gpt-5.5",
    endpoint: "/chat/completions",
    endpointKind: "openai_chat_completions",
    vendor: "openai",
    contextLength: 1_050_000,
    maxOutputTokens: 128_000,
    canStructuredOutput: true,
    canReasoningParam: true,
    structuredOutputMode: "json_schema",
    runtimePolicy: {
      temperature: 0,
      reasoningEffort: "high",
      requestTimeoutMs: 180_000,
    },
    supportedRequestParams: ["max_tokens", "reasoning", "response_format"],
    outboundAnonymizationMode: "preserve_context_semantics",
  };
}
