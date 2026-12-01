import { AI_ROLE_MAX_OUTPUT_TOKENS, OPENROUTER_MODEL_IDS } from "../../constants/ai-completions/ai-completions.constants";
import type {
  AiCompletionRequestBody,
  AiModelTarget,
  AiRequestParam,
  AiStructuredOutputRequest,
} from "../../types/ai-completions/ai-completions.types";

export function buildAiCompletionRequestBody(input: Readonly<{
  request: AiStructuredOutputRequest;
  target: AiModelTarget;
  maxOutputTokensLimit: number;
}>): AiCompletionRequestBody {
  if (input.target.endpointKind === "google_generate_content") {
    return buildGoogleGenerateContentBody(input);
  }

  if (input.target.endpointKind === "anthropic_messages") {
    return buildAnthropicMessagesBody(input);
  }

  return buildChatCompletionsBody(input);
}

function buildChatCompletionsBody(input: Readonly<{
  request: AiStructuredOutputRequest;
  target: AiModelTarget;
  maxOutputTokensLimit: number;
}>): AiCompletionRequestBody {
  return {
    model: OPENROUTER_MODEL_IDS[input.target.model] ?? input.target.model,
    messages: [{ role: "user", content: buildPrompt(input.request, input.target) }],
    ...buildMaxTokens(input.target, input.maxOutputTokensLimit),
    ...buildRuntimeTuning(input.target),
    ...buildResponseFormat(input.request, input.target),
  };
}

function buildAnthropicMessagesBody(input: Readonly<{
  request: AiStructuredOutputRequest;
  target: AiModelTarget;
  maxOutputTokensLimit: number;
}>): AiCompletionRequestBody {
  return {
    model: OPENROUTER_MODEL_IDS[input.target.model] ?? input.target.model,
    max_tokens: resolveMaxOutputTokens(input.target, input.maxOutputTokensLimit),
    messages: [{ role: "user", content: buildPrompt(input.request, input.target) }],
    ...(supports(input.target, "temperature")
      ? { temperature: input.target.runtimePolicy.temperature }
      : {}),
  };
}

function buildGoogleGenerateContentBody(input: Readonly<{
  request: AiStructuredOutputRequest;
  target: AiModelTarget;
  maxOutputTokensLimit: number;
}>): AiCompletionRequestBody {
  return {
    contents: [
      {
        role: "user",
        parts: [{ text: buildPrompt(input.request, input.target) }],
      },
    ],
    generationConfig: {
      ...(supports(input.target, "temperature")
        ? { temperature: input.target.runtimePolicy.temperature }
        : {}),
      ...(supports(input.target, "max_tokens")
        ? { maxOutputTokens: resolveMaxOutputTokens(input.target, input.maxOutputTokensLimit) }
        : {}),
      ...(input.target.structuredOutputMode === "json_schema" &&
      supports(input.target, "response_format")
        ? {
            responseMimeType: "application/json" as const,
            responseSchema: sanitizeJsonSchemaForStructuredOutput(input.request.schema) as Readonly<Record<string, unknown>>,
          }
        : {}),
    },
  };
}

function buildMaxTokens(
  target: AiModelTarget,
  maxOutputTokensLimit: number,
): Partial<Record<"max_tokens" | "max_completion_tokens", number>> {
  if (supports(target, "max_completion_tokens")) {
    return { max_completion_tokens: resolveMaxOutputTokens(target, maxOutputTokensLimit) };
  }

  if (!supports(target, "max_tokens")) {
    return {};
  }

  return { max_tokens: resolveMaxOutputTokens(target, maxOutputTokensLimit) };
}

function buildRuntimeTuning(target: AiModelTarget): Record<string, unknown> {
  return {
    ...(supports(target, "temperature")
      ? { temperature: target.runtimePolicy.temperature }
      : {}),
    ...(target.runtimePolicy.reasoningEffort && supports(target, "reasoning")
      ? { reasoning: { effort: target.runtimePolicy.reasoningEffort } }
      : {}),
    ...(target.runtimePolicy.reasoningEffort && supports(target, "reasoning_effort")
      ? { reasoning_effort: target.runtimePolicy.reasoningEffort }
      : {}),
  };
}

function buildResponseFormat(
  request: AiStructuredOutputRequest,
  target: AiModelTarget,
): Record<string, unknown> {
  if (
    target.structuredOutputMode !== "json_schema" ||
    !supports(target, "response_format")
  ) {
    return {};
  }

  return {
    response_format: {
      type: "json_schema",
      json_schema: {
        name: request.schemaName,
        strict: true,
        schema: sanitizeJsonSchemaForStructuredOutput(request.schema),
      },
    },
  };
}


type JsonSchemaRecord = Record<string, unknown>;

const OMITTED_STRUCTURED_OUTPUT_SCHEMA_KEYS = new Set([
  "$schema",
  "$defs",
  "definitions",
  "description",
  "examples",
  "default",
  "pattern",
  "format",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minItems",
  "maxItems",
  "uniqueItems",
  "minProperties",
  "maxProperties",
  "nullable",
]);

function sanitizeJsonSchemaForStructuredOutput(schema: unknown): unknown {
  return sanitizeSchemaNode(schema, schema, new Set());
}

function sanitizeSchemaNode(
  node: unknown,
  root: unknown,
  refsInProgress: Set<string>,
): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeSchemaNode(item, root, refsInProgress));
  }

  if (!isJsonSchemaRecord(node)) {
    return node;
  }

  const ref = typeof node.$ref === "string" ? node.$ref : null;
  if (ref) {
    const resolved = resolveLocalRef(root, ref);
    if (resolved && !refsInProgress.has(ref)) {
      refsInProgress.add(ref);
      const sanitized = sanitizeSchemaNode(resolved, root, refsInProgress);
      refsInProgress.delete(ref);
      return sanitized;
    }
  }

  const next: JsonSchemaRecord = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "$ref" || OMITTED_STRUCTURED_OUTPUT_SCHEMA_KEYS.has(key)) {
      continue;
    }

    next[key] = sanitizeSchemaNode(value, root, refsInProgress);
  }

  return normalizeRequiredProperties(next);
}

function normalizeRequiredProperties(schema: JsonSchemaRecord): JsonSchemaRecord {
  if (!isJsonSchemaRecord(schema.properties)) {
    return schema;
  }

  const propertyNames = Object.keys(schema.properties);
  if (propertyNames.length === 0) {
    return schema;
  }

  return {
    ...schema,
    required: propertyNames,
  };
}

function resolveLocalRef(root: unknown, ref: string): unknown | null {
  if (!ref.startsWith("#/")) {
    return null;
  }

  const path = ref
    .slice(2)
    .split("/")
    .map((item) => item.replace(/~1/g, "/").replace(/~0/g, "~"));

  let current = root;
  for (const segment of path) {
    if (!isJsonSchemaRecord(current)) {
      return null;
    }
    current = current[segment];
  }

  return current ?? null;
}

function isJsonSchemaRecord(value: unknown): value is JsonSchemaRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resolveMaxOutputTokens(
  target: AiModelTarget,
  maxOutputTokensLimit: number,
): number {
  return Math.min(
    maxOutputTokensLimit,
    AI_ROLE_MAX_OUTPUT_TOKENS[target.role],
    target.maxOutputTokens,
  );
}

function buildPrompt(
  request: AiStructuredOutputRequest,
  target: AiModelTarget,
): string {
  if (target.structuredOutputMode === "json_schema") {
    return request.prompt;
  }

  return [
    request.prompt,
    "",
    "JSON_SCHEMA:",
    JSON.stringify(request.schema),
    "",
    "Верни только валидный JSON без markdown, комментариев и пояснений.",
    "JSON обязан соответствовать JSON_SCHEMA.",
  ].join("\n");
}

function supports(target: AiModelTarget, param: AiRequestParam): boolean {
  return target.supportedRequestParams.includes(param);
}
