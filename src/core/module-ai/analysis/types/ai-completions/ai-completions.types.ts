import type {
  AiOutboundAnonymizationAuditRecord,
  AiPromptAnonymizationMode,
} from "../ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { AiModelSelection } from "../ai-model-selection/ai-model-selection.types";

export type AiProvider = "internal" | "external" | "internal_coder";

export type AiFamilyRole =
  | "sovereign"
  | "requirements_review"
  | "requirements_review_qa_focus"
  | "test_cases"
  | "qa_summary_wiki"
  | "business_documentation"
  | "final_artifact_review"
  | "coder"
  | "external_acceptance";

export type AiStructuredOutputMode = "json_schema" | "prompt_only_json";

export type AiEndpointKind =
  | "openai_chat_completions"
  | "anthropic_messages"
  | "google_generate_content"
  | "internal_openai_compatible";

export type AiModelVendor = "openai" | "anthropic" | "google" | "internal";

export type AiRequestParam =
  | "max_tokens"
  | "max_completion_tokens"
  | "temperature"
  | "reasoning"
  | "reasoning_effort"
  | "response_format";

export type AiModelProviderScope = "internal" | "external";

export type AiModelPurpose =
  | "requirements_review"
  | "requirements_review_qa_focus"
  | "test_cases"
  | "qa_summary_wiki"
  | "business_documentation"
  | "final_artifact_review"
  | "code_analysis"
  | "summarization"
  | "general_analysis"
  | "external_acceptance";

export type AiModelReasoningProfile = "primary" | "fallback" | "specialized";

export type AiStructuredOutputRequestMetadata = Readonly<{
  streamKind?: string;
  chunkId?: string;
  artifactStreamId?: string;
  workflowNodeId?: string;
  
}>;

export type AiStructuredOutputRequest = Readonly<{
  schemaName: string;
  schema: Readonly<Record<string, unknown>>;
  prompt: string;
  modelSelection?: AiModelSelection;
  metadata?: AiStructuredOutputRequestMetadata;
}>;

export type AiStructuredOutputResult = Readonly<{
  output: unknown;
  outboundAudit: AiOutboundAnonymizationAuditRecord | null;
}>;

export type AiChatMessage = Readonly<{
  role: "system" | "user" | "assistant";
  content: string;
}>;

export type AiAnthropicMessage = Readonly<{
  role: "user" | "assistant";
  content: string;
}>;

export type AiChatCompletionResponseFormat = Readonly<{
  type: "json_schema";
  json_schema: Readonly<{
    name: string;
    strict: true;
    schema: Readonly<Record<string, unknown>>;
  }>;
}>;

export type AiReasoningEffort = "low" | "medium" | "high";

export type AiChatCompletionReasoning = Readonly<{
  effort: AiReasoningEffort;
}>;

export type AiRuntimePolicy = Readonly<{
  temperature: number;
  reasoningEffort: AiReasoningEffort | null;
  requestTimeoutMs: number;
}>;

export type AiChatCompletionRequestBody = Readonly<{
  model: string;
  messages: readonly AiChatMessage[];
  max_tokens?: number;
  max_completion_tokens?: number;
  response_format?: AiChatCompletionResponseFormat;
  reasoning?: AiChatCompletionReasoning;
  reasoning_effort?: AiReasoningEffort;
  temperature?: number;
}>;

export type AiAnthropicMessagesRequestBody = Readonly<{
  model: string;
  max_tokens: number;
  messages: readonly AiAnthropicMessage[];
  temperature?: number;
}>;

export type AiGoogleGenerateContentRequestBody = Readonly<{
  contents: readonly Readonly<{
    role: "user";
    parts: readonly Readonly<{ text: string }>[];
  }>[];
  generationConfig?: Readonly<{
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: "application/json";
    responseSchema?: Readonly<Record<string, unknown>>;
  }>;
}>;

export type AiCompletionRequestBody =
  | AiChatCompletionRequestBody
  | AiAnthropicMessagesRequestBody
  | AiGoogleGenerateContentRequestBody;

export type AiChatCompletionContentBlock = Readonly<{
  type?: string;
  text?: string;
  content?: string;
  value?: string;
  arguments?: string;
  json?: unknown;
}>;

export type AiChatCompletionMessage = Readonly<{
  content?:
    | string
    | AiChatCompletionContentBlock
    | readonly AiChatCompletionContentBlock[]
    | null;
  parsed?: unknown;
  tool_calls?: readonly Readonly<{
    function?: Readonly<{
      arguments?: string;
    }>;
  }>[];
}>;

export type AiChatCompletionChoice = Readonly<{
  text?: string;
  message?: AiChatCompletionMessage;
}>;

export type AiResponseOutputContent = Readonly<{
  type?: string;
  text?: string;
  content?: string;
  value?: string;
  json?: unknown;
}>;

export type AiResponseOutputItem = Readonly<{
  content?: readonly AiResponseOutputContent[];
}>;

export type AiGoogleGenerateContentCandidate = Readonly<{
  content?: Readonly<{
    parts?: readonly Readonly<{
      text?: string;
    }>[];
  }>;
}>;

export type AiProviderUsage = Readonly<{
  input_tokens?: number;
  output_tokens?: number;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}>;

export type AiChatCompletionBody = Readonly<{
  choices?: readonly AiChatCompletionChoice[];
  candidates?: readonly AiGoogleGenerateContentCandidate[];
  content?:
    | string
    | AiChatCompletionContentBlock
    | readonly AiChatCompletionContentBlock[]
    | null;
  output_text?: string;
  output?: readonly AiResponseOutputItem[];
  parsed?: unknown;
  response?: unknown;
  usage?: AiProviderUsage;
}>;

export type AiModelCapabilities = Readonly<{
  providerScope: AiModelProviderScope;
  vendor: AiModelVendor;
  endpointKind: AiEndpointKind;
  contextLength: number;
  maxOutputTokens: number;
  reasoningProfile: AiModelReasoningProfile;
  structuredOutputMode: AiStructuredOutputMode;
  recommendedFor: readonly AiModelPurpose[];
  defaultTemperature: number;
  defaultReasoningEffort: AiReasoningEffort | null;
  supportedRequestParams: readonly AiRequestParam[];
}>;

export type AiModelTarget = Readonly<{
  provider: AiProvider;
  role: AiFamilyRole;
  model: string;
  canonicalModel: string;
  endpoint: string;
  endpointKind: AiEndpointKind;
  vendor: AiModelVendor;
  contextLength: number;
  maxOutputTokens: number;
  canStructuredOutput: boolean;
  canReasoningParam: boolean;
  structuredOutputMode: AiStructuredOutputMode;
  runtimePolicy: AiRuntimePolicy;
  supportedRequestParams: readonly AiRequestParam[];
  outboundAnonymizationMode?: AiPromptAnonymizationMode;
}>;
