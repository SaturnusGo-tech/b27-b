import {
  AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
  AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL,
  AI_EXTERNAL_GEMINI_3_1_PRO_MODEL,
  AI_EXTERNAL_GROK_4_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_2_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_4_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
  AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL,
  AI_INTERNAL_GLM_4_7_MODEL,
  AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
  AI_TEST_CASES_SCHEMA_NAME,
} from "../../../constants/ai-completions/ai-completions.constants";
import { AiCompletionTargetResolverService } from "../../../services/ai-completion-target-resolver/ai-completion-target-resolver.service";
import { AiModelSelectionService } from "../../../services/ai-model-selection/ai-model-selection.service";
import { DomainValidationError } from "../../../../../../shared/errors/exceptions/validation/validation.error";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";

const EXTERNAL_TOP_CHAIN = [
  AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL,
  AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_4_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_2_MODEL,
] as const;

const TEST_CASES_CHAIN = [
  AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
  AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_4_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_2_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
] as const;

const INTERNAL_CHAIN = [
  AI_INTERNAL_GLM_4_7_MODEL,
  AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL,
] as const;

describe("AI model routing", () => {
  it("defaults to the approved external review chain when the client does not pass model selection", () => {
    const targets = createResolver().resolveCandidates(
      AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
    );

    expect(targets.map((target) => target.provider)).toEqual(
      EXTERNAL_TOP_CHAIN.map(() => "external"),
    );
    expect(targets.map((target) => target.model)).toEqual(EXTERNAL_TOP_CHAIN);
  });

  it("uses only the internal GLM and Terminus chain when QA explicitly selects internal mode", () => {
    const targets = createResolver().resolveCandidates(
      AI_TEST_CASES_SCHEMA_NAME,
      { mode: "internal", modelId: "glm-4-7" },
    );

    expect(targets.map((target) => target.provider)).toEqual([
      "internal",
      "internal",
    ]);
    expect(targets.map((target) => target.model)).toEqual(INTERNAL_CHAIN);
  });

  it("rejects inactive external models that are not selectable for active routing", () => {
    expect(() =>
      createResolver().resolveCandidates(
        AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
        { mode: "external", modelId: AI_EXTERNAL_GROK_4_MODEL },
      ),
    ).toThrow(DomainValidationError);
    expect(() =>
      createResolver().resolveCandidates(
        AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
        { mode: "external", modelId: AI_EXTERNAL_GEMINI_3_1_PRO_MODEL },
      ),
    ).toThrow(DomainValidationError);
  });

  it("routes GPT-5.5 through OpenRouter endpoint with reasoning and JSON schema output", () => {
    const target = createResolver().resolveCandidates(
      AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
      { mode: "external", modelId: AI_EXTERNAL_OPENAI_GPT_5_5_MODEL },
    )[0];

    expect(target).toMatchObject({
      model: AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
      endpoint: "/chat/completions",
      endpointKind: "openai_chat_completions",
      vendor: "openai",
      structuredOutputMode: "json_schema",
      supportedRequestParams: [
        "max_tokens",
        "reasoning",
        "response_format",
      ],
    });
    expect(target?.runtimePolicy.reasoningEffort).toBe("high");
  });

  it("routes Claude through OpenRouter chat endpoint without native reasoning params", () => {
    const target = createResolver().resolveCandidates(
      AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
      { mode: "external", modelId: AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL },
    )[0];

    expect(target).toMatchObject({
      model: AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
      endpoint: "/chat/completions",
      endpointKind: "openai_chat_completions",
      vendor: "anthropic",
      structuredOutputMode: "prompt_only_json",
      supportedRequestParams: ["max_tokens"],
    });
    expect(target?.runtimePolicy.reasoningEffort).toBeNull();
  });

  it("keeps only the approved external chain without internal fallback", () => {
    const targets = createResolver().resolveCandidates(
      AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
      { mode: "external", modelId: AI_EXTERNAL_OPENAI_GPT_5_5_MODEL },
    );

    expect(targets.map((target) => target.model)).toEqual(EXTERNAL_TOP_CHAIN);
    expect(targets.every((target) => target.provider === "external")).toBe(true);
  });

  it("routes external auto by role-specific approved chains for review and test cases", () => {
    const reviewTargets = createResolver().resolveCandidates(
      AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
      { mode: "external", modelId: "external:auto" },
    );
    const testCaseTargets = createResolver().resolveCandidates(
      AI_TEST_CASES_SCHEMA_NAME,
      { mode: "external", modelId: "external:auto" },
    );

    expect(reviewTargets.map((target) => target.model)).toEqual([
      ...EXTERNAL_TOP_CHAIN,
    ]);
    expect(testCaseTargets.map((target) => target.model)).toEqual([
      ...TEST_CASES_CHAIN,
    ]);
  });

  it("keeps agent reasoning on the selected external chain when session mode is external", () => {
    const targets = createResolver().resolveCandidates(
      "analysis_agent_reasoning",
      { mode: "external", modelId: "external:auto" },
    );

    expect(targets.map((target) => target.provider)).toEqual(
      EXTERNAL_TOP_CHAIN.map(() => "external"),
    );
    expect(targets.map((target) => target.model)).toEqual(EXTERNAL_TOP_CHAIN);
  });

  it("does not send reasoning effort to internal models", () => {
    const target = createResolver().resolveCandidates(
      AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
      { mode: "internal", modelId: "internal:auto" },
    )[0];

    expect(target?.model).toBe(AI_INTERNAL_GLM_4_7_MODEL);
    expect(target?.runtimePolicy.reasoningEffort).toBeNull();
  });

  it("rejects a client-selected model that is not known or selectable", () => {
    expect(() =>
      createResolver().resolveCandidates(
        AI_REQUIREMENTS_REVIEW_SCHEMA_NAME,
        { mode: "external", modelId: "unknown-model" },
      ),
    ).toThrow(DomainValidationError);
  });

  it("does not resolve external acceptance when internal mode is active", () => {
    const target = createResolver().resolveExternalAcceptanceTarget({
      mode: "internal",
      modelId: "internal:auto",
    });

    expect(target).toBeNull();
  });
});

function createResolver(
  overrides: Partial<AppConfigService["ai"]> = {},
): AiCompletionTargetResolverService {
  const config = {
    ai: {
      provider: "external",
      externalModelId: "external:auto",
      internalCoderModelId: "qwen3-coder-480b-a35b-runtime",
      internalFallbackModelId: AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL,
      internalModelId: AI_INTERNAL_GLM_4_7_MODEL,
      internalReviewModelId: AI_INTERNAL_GLM_4_7_MODEL,
      internalSovereignModelId: AI_INTERNAL_GLM_4_7_MODEL,
      internalTestCasesModelId: AI_INTERNAL_GLM_4_7_MODEL,
      internalSovereignModelIds: INTERNAL_CHAIN,
      internalReviewModelIds: INTERNAL_CHAIN,
      internalTestCasesModelIds: INTERNAL_CHAIN,
      externalSovereignModelIds: EXTERNAL_TOP_CHAIN,
      externalReviewModelIds: EXTERNAL_TOP_CHAIN,
      externalTestCasesModelIds: TEST_CASES_CHAIN,
      externalQaSummaryModelIds: EXTERNAL_TOP_CHAIN,
      externalBusinessDocumentationModelIds: EXTERNAL_TOP_CHAIN,
      externalFinalReviewModelIds: [
        AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
        AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
      ],
      externalAcceptanceModelIds: [
        AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
        AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
      ],
      externalAcceptanceModelId: AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
      externalAcceptanceEnabled: true,
      externalAcceptanceRequired: false,
      externalAcceptanceMaxPromptChars: 260_000,
      externalAcceptanceSkipOversizedPrompt: true,
      transportRetryAttempts: 3,
      transportRetryBaseDelayMs: 750,
      orchestration: {
        enabled: true,
        maxParallelChunks: 4,
        maxParallelChunksPerModel: 1,
        finalReviewEnabled: true,
        requireHealthyPrimaryModels: false,
      },
      ...overrides,
    },
    openAiLimits: {
      maxOutputTokens: 128_000,
      externalReasoningRequestTimeoutMs: 600_000,
      internalReasoningRequestTimeoutMs: 240_000,
    },
  } as AppConfigService;

  return new AiCompletionTargetResolverService(
    config,
    new AiModelSelectionService(config),
  );
}
