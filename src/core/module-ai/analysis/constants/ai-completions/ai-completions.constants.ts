import type {
  AiEndpointKind,
  AiFamilyRole,
  AiModelCapabilities,
  AiRequestParam,
  AiRuntimePolicy,
} from "../../types/ai-completions/ai-completions.types";

export const AI_COMPLETIONS_PROVIDER = "ai_execution";

export const AI_EXTERNAL_OPENAI_GPT_5_5_MODEL = "gpt-5.5";
export const AI_EXTERNAL_OPENAI_GPT_5_4_MODEL = "gpt-5.4";
export const AI_EXTERNAL_OPENAI_GPT_5_2_MODEL = "gpt-5.2";
export const AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL = "claude-sonnet-4-6";
export const AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL = "claude-opus-4-7";
export const AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL = "claude-opus-4-6";

// Legacy external identifiers are kept only for validation/error messages and
// old imports. They are intentionally absent from AI_APPROVED_EXTERNAL_MODEL_IDS
// and AI_MODEL_CAPABILITIES, so they cannot enter active external routing.
export const AI_EXTERNAL_OPENAI_GPT_5_1_MODEL = "gpt-5.1";
export const AI_EXTERNAL_GEMINI_3_1_PRO_MODEL = "gemini-3.1-pro-preview";
export const AI_EXTERNAL_GROK_4_MODEL = "grok-4";
export const AI_EXTERNAL_QWEN_3_6_PLUS_MODEL = "qwen3.6-plus";
export const AI_EXTERNAL_QWEN_3_5_397B_MODEL = "qwen3.5-397b-a17b";
export const AI_EXTERNAL_MINIMAX_M2_7_MODEL = "minimax/minimax-m2.7";
export const AI_EXTERNAL_CLAUDE_OPUS_4_5_MODEL = "claude-opus-4-5";
export const AI_EXTERNAL_CLAUDE_SONNET_4_0_MODEL = "claude-sonnet-4-0";

export const AI_INTERNAL_DEEPSEEK_V4_PRO_MODEL = "deepseek-v4-pro";
export const AI_INTERNAL_DEEPSEEK_V4_FLASH_MODEL = "deepseek-v4-flash";
export const AI_INTERNAL_GLM_4_7_MODEL = "glm-4-7";
export const AI_INTERNAL_DEEPSEEK_V3_2_MODEL = "deepseek-v3-2";
export const AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL = "deepseek-v3-1-terminus";
export const AI_INTERNAL_QWEN_397B_MODEL = "qwen3-5-397b-a17b-fp8";
export const AI_INTERNAL_QWEN_CODER_480B_MODEL = "qwen3-coder-480b-a35b-runtime";

export const AI_REQUIREMENTS_REVIEW_SCHEMA_NAME = "requirements_review";
export const AI_REQUIREMENTS_REVIEW_QA_FOCUS_SCHEMA_NAME =
  "requirements_review_qa_focus";
export const AI_TEST_CASES_SCHEMA_NAME = "test_cases";

export const AI_APPROVED_EXTERNAL_MODEL_IDS = [
  AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
  AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
  AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_2_MODEL,
  AI_EXTERNAL_OPENAI_GPT_5_4_MODEL,
] as const;

export const OPENROUTER_COMPLETIONS_PATH = "/chat/completions";

// Keep SOVA selection IDs stable for saved sessions and translate them at the HTTP boundary.
export const OPENROUTER_MODEL_IDS: Readonly<Record<string, string>> = {
  [AI_EXTERNAL_OPENAI_GPT_5_5_MODEL]: "openai/gpt-5.5",
  [AI_EXTERNAL_OPENAI_GPT_5_4_MODEL]: "openai/gpt-5.4",
  [AI_EXTERNAL_OPENAI_GPT_5_2_MODEL]: "openai/gpt-5.2",
  [AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL]: "anthropic/claude-sonnet-4.6",
  [AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL]: "anthropic/claude-opus-4.7",
  [AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL]: "anthropic/claude-opus-4.6",
  [AI_INTERNAL_DEEPSEEK_V4_PRO_MODEL]: "deepseek/deepseek-v4-pro",
  [AI_INTERNAL_DEEPSEEK_V4_FLASH_MODEL]: "deepseek/deepseek-v4-flash",
  [AI_INTERNAL_GLM_4_7_MODEL]: "z-ai/glm-4.7",
  [AI_INTERNAL_DEEPSEEK_V3_2_MODEL]: "deepseek/deepseek-v3.2",
  [AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL]: "deepseek/deepseek-v3.1-terminus",
  [AI_INTERNAL_QWEN_397B_MODEL]: "qwen/qwen3.5-397b-a17b",
  [AI_INTERNAL_QWEN_CODER_480B_MODEL]: "qwen/qwen3-coder",
};

export const AI_CANONICAL_MODEL_ENDPOINTS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.keys(OPENROUTER_MODEL_IDS).map(model => [model, OPENROUTER_COMPLETIONS_PATH]),
);
export const AI_ENDPOINT_KIND_BY_ENDPOINT: Readonly<Record<string, AiEndpointKind>> = {
  [OPENROUTER_COMPLETIONS_PATH]: "openai_chat_completions",
};

export const AI_MODEL_ALIASES = {
  "openai/gpt-5.5": AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
  "openai-gpt-5.5": AI_EXTERNAL_OPENAI_GPT_5_5_MODEL,
  "openai/gpt-5.4": AI_EXTERNAL_OPENAI_GPT_5_4_MODEL,
  "openai-gpt-5.4": AI_EXTERNAL_OPENAI_GPT_5_4_MODEL,
  "openai/gpt-5.2": AI_EXTERNAL_OPENAI_GPT_5_2_MODEL,
  "openai-gpt-5.2": AI_EXTERNAL_OPENAI_GPT_5_2_MODEL,
  "anthropic/claude-sonnet-4-6": AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL,
  "anthropic/claude-opus-4-7": AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,
  "anthropic/claude-opus-4-6": AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL,
  "claude-sonnet-latest": AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL,
  "claude-opus-latest": AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL,

  "deepseek-v4": AI_INTERNAL_DEEPSEEK_V4_PRO_MODEL,
  "deepseek-v4-pro": AI_INTERNAL_DEEPSEEK_V4_PRO_MODEL,
  "deepseek-v4-latest": AI_INTERNAL_DEEPSEEK_V4_PRO_MODEL,
  "deepseek-flash": AI_INTERNAL_DEEPSEEK_V4_FLASH_MODEL,
  "glm-latest": AI_INTERNAL_GLM_4_7_MODEL,
  "glm-45-runtime": AI_INTERNAL_GLM_4_7_MODEL,
  smart: AI_INTERNAL_GLM_4_7_MODEL,
  "deepseek-latest": AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL,
  "qwen-397b-latest": AI_INTERNAL_QWEN_397B_MODEL,
} as const;

const OPENAI_GPT_REASONING_PARAMS = [
  "max_tokens",
  "reasoning",
  "response_format",
] as const satisfies readonly AiRequestParam[];

const ANTHROPIC_MESSAGES_PARAMS = [
  "max_tokens",
] as const satisfies readonly AiRequestParam[];

const INTERNAL_STRUCTURED_PARAMS = [
  "max_tokens",
  "temperature",
  "response_format",
] as const satisfies readonly AiRequestParam[];

const PROMPT_ONLY_CHAT_PARAMS = [
  "max_tokens",
  "temperature",
] as const satisfies readonly AiRequestParam[];

const REVIEW_AND_DOC_PURPOSES = [
  "requirements_review",
  "qa_summary_wiki",
  "business_documentation",
  "final_artifact_review",
  "external_acceptance",
] as const;

export const AI_MODEL_CAPABILITIES: Readonly<Record<string, AiModelCapabilities>> = {
  [AI_EXTERNAL_OPENAI_GPT_5_5_MODEL]: {
    providerScope: "external",
    vendor: "openai",
    endpointKind: "openai_chat_completions",
    contextLength: 1_050_000,
    maxOutputTokens: 128_000,
    reasoningProfile: "primary",
    structuredOutputMode: "json_schema",
    recommendedFor: [
      "requirements_review",
      "test_cases",
      "qa_summary_wiki",
      "business_documentation",
      "final_artifact_review",
      "external_acceptance",
    ],
    defaultTemperature: 0,
    defaultReasoningEffort: "high",
    supportedRequestParams: OPENAI_GPT_REASONING_PARAMS,
  },
  [AI_EXTERNAL_CLAUDE_SONNET_4_6_MODEL]: {
    providerScope: "external",
    vendor: "anthropic",
    endpointKind: "openai_chat_completions",
    contextLength: 1_000_000,
    maxOutputTokens: 128_000,
    reasoningProfile: "fallback",
    structuredOutputMode: "prompt_only_json",
    recommendedFor: [
      "test_cases",
      "qa_summary_wiki",
      "business_documentation",
      "requirements_review",
    ],
    defaultTemperature: 0,
    defaultReasoningEffort: null,
    supportedRequestParams: ANTHROPIC_MESSAGES_PARAMS,
  },
  [AI_EXTERNAL_CLAUDE_OPUS_4_7_MODEL]: {
    providerScope: "external",
    vendor: "anthropic",
    endpointKind: "openai_chat_completions",
    contextLength: 1_000_000,
    maxOutputTokens: 128_000,
    reasoningProfile: "specialized",
    structuredOutputMode: "prompt_only_json",
    recommendedFor: REVIEW_AND_DOC_PURPOSES,
    defaultTemperature: 0,
    defaultReasoningEffort: null,
    supportedRequestParams: ANTHROPIC_MESSAGES_PARAMS,
  },
  [AI_EXTERNAL_CLAUDE_OPUS_4_6_MODEL]: {
    providerScope: "external",
    vendor: "anthropic",
    endpointKind: "openai_chat_completions",
    contextLength: 1_000_000,
    maxOutputTokens: 128_000,
    reasoningProfile: "specialized",
    structuredOutputMode: "prompt_only_json",
    recommendedFor: REVIEW_AND_DOC_PURPOSES,
    defaultTemperature: 0,
    defaultReasoningEffort: null,
    supportedRequestParams: ANTHROPIC_MESSAGES_PARAMS,
  },
  [AI_EXTERNAL_OPENAI_GPT_5_2_MODEL]: {
    providerScope: "external",
    vendor: "openai",
    endpointKind: "openai_chat_completions",
    contextLength: 400_000,
    maxOutputTokens: 128_000,
    reasoningProfile: "fallback",
    structuredOutputMode: "json_schema",
    recommendedFor: [
      "test_cases",
      "business_documentation",
      "requirements_review",
      "external_acceptance",
    ],
    defaultTemperature: 0,
    defaultReasoningEffort: "high",
    supportedRequestParams: OPENAI_GPT_REASONING_PARAMS,
  },
  [AI_EXTERNAL_OPENAI_GPT_5_4_MODEL]: {
    providerScope: "external",
    vendor: "openai",
    endpointKind: "openai_chat_completions",
    contextLength: 400_000,
    maxOutputTokens: 128_000,
    reasoningProfile: "primary",
    structuredOutputMode: "json_schema",
    recommendedFor: [
      "test_cases",
      "requirements_review",
      "qa_summary_wiki",
      "business_documentation",
      "external_acceptance",
    ],
    defaultTemperature: 0,
    defaultReasoningEffort: "high",
    supportedRequestParams: OPENAI_GPT_REASONING_PARAMS,
  },

  [AI_INTERNAL_DEEPSEEK_V4_PRO_MODEL]: {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "openai_chat_completions",
    contextLength: 256_000,
    maxOutputTokens: 32_000,
    reasoningProfile: "primary",
    structuredOutputMode: "json_schema",
    recommendedFor: ["requirements_review", "test_cases", "general_analysis"],
    defaultTemperature: 0,
    defaultReasoningEffort: "high",
    supportedRequestParams: INTERNAL_STRUCTURED_PARAMS,
  },
  [AI_INTERNAL_DEEPSEEK_V4_FLASH_MODEL]: {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "openai_chat_completions",
    contextLength: 256_000,
    maxOutputTokens: 32_000,
    reasoningProfile: "primary",
    structuredOutputMode: "json_schema",
    recommendedFor: ["requirements_review", "test_cases", "general_analysis"],
    defaultTemperature: 0,
    defaultReasoningEffort: "high",
    supportedRequestParams: INTERNAL_STRUCTURED_PARAMS,
  },
  [AI_INTERNAL_GLM_4_7_MODEL]: {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "openai_chat_completions",
    contextLength: 256_000,
    maxOutputTokens: 32_000,
    reasoningProfile: "fallback",
    structuredOutputMode: "json_schema",
    recommendedFor: ["requirements_review", "test_cases", "general_analysis"],
    defaultTemperature: 0.05,
    defaultReasoningEffort: "high",
    supportedRequestParams: INTERNAL_STRUCTURED_PARAMS,
  },
  [AI_INTERNAL_DEEPSEEK_V3_2_MODEL]: {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "openai_chat_completions",
    contextLength: 256_000,
    maxOutputTokens: 32_000,
    reasoningProfile: "fallback",
    structuredOutputMode: "json_schema",
    recommendedFor: ["requirements_review", "test_cases", "code_analysis"],
    defaultTemperature: 0.05,
    defaultReasoningEffort: "high",
    supportedRequestParams: INTERNAL_STRUCTURED_PARAMS,
  },
  [AI_INTERNAL_DEEPSEEK_TERMINUS_MODEL]: {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "openai_chat_completions",
    contextLength: 256_000,
    maxOutputTokens: 32_000,
    reasoningProfile: "fallback",
    structuredOutputMode: "json_schema",
    recommendedFor: ["requirements_review", "test_cases", "code_analysis"],
    defaultTemperature: 0.05,
    defaultReasoningEffort: "high",
    supportedRequestParams: INTERNAL_STRUCTURED_PARAMS,
  },
  [AI_INTERNAL_QWEN_397B_MODEL]: {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "openai_chat_completions",
    contextLength: 256_000,
    maxOutputTokens: 32_000,
    reasoningProfile: "fallback",
    structuredOutputMode: "json_schema",
    recommendedFor: ["summarization", "general_analysis", "test_cases"],
    defaultTemperature: 0.1,
    defaultReasoningEffort: null,
    supportedRequestParams: INTERNAL_STRUCTURED_PARAMS,
  },
  [AI_INTERNAL_QWEN_CODER_480B_MODEL]: {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "openai_chat_completions",
    contextLength: 256_000,
    maxOutputTokens: 32_000,
    reasoningProfile: "specialized",
    structuredOutputMode: "json_schema",
    recommendedFor: ["code_analysis"],
    defaultTemperature: 0.05,
    defaultReasoningEffort: "high",
    supportedRequestParams: INTERNAL_STRUCTURED_PARAMS,
  },
} as const;

export const AI_ROLE_RUNTIME_POLICIES: Readonly<Record<AiFamilyRole, AiRuntimePolicy>> = {
  sovereign: {
    temperature: 0.1,
    reasoningEffort: "high",
    requestTimeoutMs: 180_000,
  },
  requirements_review: {
    temperature: 0,
    reasoningEffort: "high",
    requestTimeoutMs: 600_000,
  },
  requirements_review_qa_focus: {
    temperature: 0,
    reasoningEffort: "medium",
    requestTimeoutMs: 90_000,
  },
  test_cases: {
    temperature: 0,
    reasoningEffort: "high",
    requestTimeoutMs: 600_000,
  },
  qa_summary_wiki: {
    temperature: 0,
    reasoningEffort: "high",
    requestTimeoutMs: 600_000,
  },
  business_documentation: {
    temperature: 0,
    reasoningEffort: "high",
    requestTimeoutMs: 600_000,
  },
  final_artifact_review: {
    temperature: 0,
    reasoningEffort: "high",
    requestTimeoutMs: 600_000,
  },
  coder: {
    temperature: 0.05,
    reasoningEffort: "high",
    requestTimeoutMs: 240_000,
  },
  external_acceptance: {
    temperature: 0,
    reasoningEffort: "high",
    requestTimeoutMs: 600_000,
  },
} as const;

export const AI_ROLE_MAX_OUTPUT_TOKENS: Readonly<Record<AiFamilyRole, number>> = {
  sovereign: 16_000,
  requirements_review: 64_000,
  requirements_review_qa_focus: 12_000,
  test_cases: 64_000,
  qa_summary_wiki: 32_000,
  business_documentation: 48_000,
  final_artifact_review: 32_000,
  coder: 24_000,
  external_acceptance: 64_000,
} as const;

const AI_ALIAS_ENDPOINTS = Object.fromEntries(
  Object.entries(AI_MODEL_ALIASES).flatMap(([alias, canonicalModel]) => {
    const endpoint = AI_CANONICAL_MODEL_ENDPOINTS[canonicalModel];
    return endpoint ? [[alias, endpoint] as const] : [];
  }),
);

export const AI_CHAT_COMPLETION_ENDPOINTS: Readonly<Record<string, string>> = {
  ...AI_CANONICAL_MODEL_ENDPOINTS,
  ...AI_ALIAS_ENDPOINTS,
} as const;

export const AI_CANONICAL_MODEL_BY_ID: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    Object.keys(AI_CANONICAL_MODEL_ENDPOINTS).map((model) => [model, model]),
  ),
  ...Object.fromEntries(Object.entries(OPENROUTER_MODEL_IDS).map(([id, slug]) => [slug, id])),
  ...AI_MODEL_ALIASES,
} as const;
