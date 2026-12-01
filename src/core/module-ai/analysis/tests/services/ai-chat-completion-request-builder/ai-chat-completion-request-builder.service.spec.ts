import { AiChatCompletionRequestBuilderService } from "../../../services/ai-chat-completion-request-builder/ai-chat-completion-request-builder.service";
import type {
  AiModelTarget,
  AiStructuredOutputRequest,
} from "../../../types/ai-completions/ai-completions.types";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";

describe("AI chat completion request builder", () => {
  it("sends high reasoning effort when the selected target supports reasoning", () => {
    const body = createBuilder().build(createInput(), createTarget({
      reasoningEffort: "high",
    })) as Record<string, unknown>;

    expect(body.reasoning).toEqual({ effort: "high" });
  });

  it("uses OpenAI reasoning fields for direct GPT models", () => {
    const body = createBuilder().build(createInput(), createTarget({
      reasoningEffort: "high",
      supportedRequestParams: [
        "max_completion_tokens",
        "reasoning_effort",
        "response_format",
      ],
    })) as Record<string, unknown>;

    expect(body).toMatchObject({
      max_completion_tokens: 12_000,
      reasoning_effort: "high",
    });
    expect(body).not.toHaveProperty("max_tokens");
    expect(body).not.toHaveProperty("reasoning");
  });

  it("omits reasoning parameter for targets that do not support it", () => {
    const body = createBuilder().build(createInput(), createTarget({
      reasoningEffort: "high",
      supportedRequestParams: ["max_tokens", "temperature", "response_format"],
    })) as Record<string, unknown>;

    expect(body).not.toHaveProperty("reasoning");
  });

  it("omits temperature when provider params do not allow it", () => {
    const body = createBuilder().build(createInput(), createTarget({
      supportedRequestParams: ["max_tokens", "reasoning", "response_format"],
    })) as Record<string, unknown>;

    expect(body).not.toHaveProperty("temperature");
  });

  it("caps max output tokens by role even when env config is oversized", () => {
    const body = createBuilder(940_000).build(
      createInput(),
      createTarget({ reasoningEffort: "high" }),
    ) as Record<string, unknown>;

    expect(body.max_tokens).toBe(64_000);
  });

  it("keeps a smaller configured output token limit", () => {
    const body = createBuilder(8_000).build(
      createInput(),
      createTarget({ reasoningEffort: "high" }),
    ) as Record<string, unknown>;

    expect(body.max_tokens).toBe(8_000);
  });


  it("sanitizes JSON schema validation keywords that providers reject in strict structured output", () => {
    const body = createBuilder().build({
      ...createInput(),
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["items"],
        properties: {
          items: {
            type: "array",
            minItems: 1,
            maxItems: 10,
            items: { $ref: "#/$defs/item" },
          },
        },
        $defs: {
          item: {
            type: "object",
            additionalProperties: false,
            required: ["id"],
            properties: {
              id: { type: "string", pattern: "^TC-", minLength: 1, maxLength: 20 },
            },
          },
        },
      },
    }, createTarget({
      supportedRequestParams: ["max_tokens", "temperature", "response_format"],
    })) as Record<string, unknown>;

    const responseFormat = body.response_format as Record<string, unknown>;
    const jsonSchema = responseFormat.json_schema as Record<string, unknown>;
    const schema = jsonSchema.schema as Record<string, unknown>;
    const serialized = JSON.stringify(schema);

    expect(serialized).not.toContain("$defs");
    expect(serialized).not.toContain("$ref");
    expect(serialized).not.toContain("minItems");
    expect(serialized).not.toContain("maxItems");
    expect(serialized).not.toContain("pattern");
    expect(serialized).not.toContain("minLength");
    expect(serialized).not.toContain("maxLength");
    expect(schema).toMatchObject({
      type: "object",
      additionalProperties: false,
      required: ["items"],
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id"],
            properties: { id: { type: "string" } },
          },
        },
      },
    });
  });

  it("uses Google generateContent payload for direct Gemini models", () => {
    const body = createBuilder().build(
      createInput(),
      createTarget({
        endpoint: "/google/v1beta/models/gemini-3.1-pro-preview:generateContent",
        endpointKind: "google_generate_content",
        vendor: "google",
        model: "gemini-3.1-pro-preview",
        supportedRequestParams: ["max_tokens", "temperature", "response_format"],
        reasoningEffort: null,
      }),
    ) as Record<string, unknown>;

    expect(body).toMatchObject({
      contents: [{
        role: "user",
        parts: [{ text: "Return JSON." }],
      }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 12_000,
        responseMimeType: "application/json",
        responseSchema: createInput().schema,
      },
    });
    expect(body).not.toHaveProperty("messages");
    expect(body).not.toHaveProperty("model");
  });
});

function createBuilder(
  maxOutputTokens = 12_000,
): AiChatCompletionRequestBuilderService {
  return new AiChatCompletionRequestBuilderService({
    openAiLimits: {
      maxOutputTokens,
    },
  } as AppConfigService);
}

function createInput(): AiStructuredOutputRequest {
  return {
    schemaName: "requirements_review",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["result"],
      properties: {
        result: { type: "string" },
      },
    },
    prompt: "Return JSON.",
  };
}

type TargetOverrides = Partial<AiModelTarget["runtimePolicy"]> &
  Partial<
    Pick<
      AiModelTarget,
      | "endpoint"
      | "endpointKind"
      | "vendor"
      | "contextLength"
      | "maxOutputTokens"
      | "canStructuredOutput"
      | "canReasoningParam"
      | "model"
      | "canonicalModel"
      | "structuredOutputMode"
      | "supportedRequestParams"
    >
  >;

function createTarget(overrides: TargetOverrides): AiModelTarget {
  return {
    provider: "internal",
    role: "requirements_review",
    model: overrides.model ?? "glm-4-7",
    canonicalModel: overrides.canonicalModel ?? overrides.model ?? "glm-4-7",
    endpoint: overrides.endpoint ?? "/internal/glm-4-7/v1/chat/completions",
    endpointKind: overrides.endpointKind ?? "internal_openai_compatible",
    vendor: overrides.vendor ?? "internal",
    contextLength: overrides.contextLength ?? 1_000_000,
    maxOutputTokens: overrides.maxOutputTokens ?? 128_000,
    canStructuredOutput: overrides.canStructuredOutput ?? true,
    canReasoningParam: overrides.canReasoningParam ?? true,
    structuredOutputMode: overrides.structuredOutputMode ?? "json_schema",
    runtimePolicy: {
      temperature: 0,
      reasoningEffort: Object.prototype.hasOwnProperty.call(
        overrides,
        "reasoningEffort",
      )
        ? overrides.reasoningEffort ?? null
        : "high",
      requestTimeoutMs: 240_000,
    },
    supportedRequestParams: overrides.supportedRequestParams ?? [
      "max_tokens",
      "temperature",
      "reasoning",
      "response_format",
    ],
  };
}
