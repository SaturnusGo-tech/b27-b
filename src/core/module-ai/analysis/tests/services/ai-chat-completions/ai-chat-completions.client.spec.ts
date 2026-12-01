import { AiChatCompletionsClient } from "../../../services/ai-chat-completions/ai-chat-completions.client";
import type {
  AiModelTarget,
  AiStructuredOutputRequest,
} from "../../../types/ai-completions/ai-completions.types";
import { ExternalSourceError } from "../../../../../../shared/errors/exceptions/external-source/external-source.error";
import { TransientDependencyError } from "../../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";

describe("AiChatCompletionsClient", () => {
  it("skips the remaining external models after external access is denied without falling back to internal", async () => {
    const externalPrimary = createTarget("external", "gpt-5.5");
    const externalSecondary = createTarget("external", "gemini-3.1-pro-preview");
    const calledModels: string[] = [];

    const client = new AiChatCompletionsClient(
      {
        resolveCandidates: () => [
          externalPrimary,
          externalSecondary,
        ],
      } as never,
      {
        execute: jest.fn(async (_input, target: AiModelTarget) => {
          calledModels.push(target.model);

          if (target === externalPrimary) {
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
          }

          throw new Error("secondary external model must not be called");
        }),
      } as never,
    );

    await expect(
      client.createStructuredObjectWithAudit(createRequest()),
    ).rejects.toMatchObject({
      code: "AI_COMPLETION_REJECTED",
      metadata: { status: 403, model: "gpt-5.5" },
    });
    expect(calledModels).toEqual(["gpt-5.5"]);
  });

  it("stops after the first target when the AI provider host cannot be resolved", async () => {
    const externalPrimary = createTarget("external", "gpt-5.5");
    const externalSecondary = createTarget("external", "gemini-3.1-pro-preview");
    const calledModels: string[] = [];

    const client = new AiChatCompletionsClient(
      {
        resolveCandidates: () => [
          externalPrimary,
          externalSecondary,
        ],
      } as never,
      {
        execute: jest.fn(async (_input, target: AiModelTarget) => {
          calledModels.push(target.model);
          throw new TransientDependencyError(
            "AI_COMPLETION_FAILED",
            "AI provider did not return a usable response",
            {
              causeCode: "ENOTFOUND",
              causeMessage: "getaddrinfo ENOTFOUND openrouter.ai",
            },
          );
        }),
      } as never,
    );

    await expect(
      client.createStructuredObjectWithAudit(createRequest()),
    ).rejects.toMatchObject({
      code: "AI_COMPLETION_FAILED",
      metadata: { causeCode: "ENOTFOUND" },
    });
    expect(calledModels).toEqual(["gpt-5.5"]);
  });

  it("does not fan out to backup models after provider quota is exhausted", async () => {
    const externalPrimary = createTarget("external", "gpt-5.5");
    const externalSecondary = createTarget("external", "claude-opus-4-7");
    const calledModels: string[] = [];

    const client = new AiChatCompletionsClient(
      {
        resolveCandidates: () => [externalPrimary, externalSecondary],
      } as never,
      {
        execute: jest.fn(async (_input, target: AiModelTarget) => {
          calledModels.push(target.model);
          throw new ExternalSourceError(
            "AI_PROVIDER_QUOTA_EXHAUSTED",
            "AI provider quota is exhausted",
            {
              status: 429,
              model: target.model,
              mode: target.provider,
              providerBackpressureKind: "quota_exhausted",
              upstreamBodyPreview:
                '{"error":"Quota exceeded","message":"daily cost limit exceeded"}',
            },
          );
        }),
      } as never,
    );

    await expect(
      client.createStructuredObjectWithAudit(createRequest()),
    ).rejects.toMatchObject({
      code: "AI_PROVIDER_QUOTA_EXHAUSTED",
      metadata: { status: 429, model: "gpt-5.5" },
    });
    expect(calledModels).toEqual(["gpt-5.5"]);
  });

});

function createRequest(): AiStructuredOutputRequest {
  return {
    schemaName: "requirements_review",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
    },
    prompt: "Проверь требования.",
    modelSelection: { mode: "external", modelId: "external:auto" },
  };
}

function createTarget(
  provider: AiModelTarget["provider"],
  model: string,
): AiModelTarget {
  return {
    provider,
    role: "requirements_review",
    model,
    canonicalModel: model,
    endpoint: endpointFor(provider, model),
    endpointKind: provider === "external" && model === "gemini-3.1-pro-preview"
      ? "google_generate_content"
      : provider === "external" && model.startsWith("claude-")
        ? "anthropic_messages"
        : provider === "external"
          ? "openai_chat_completions"
          : "internal_openai_compatible",
    vendor: provider === "external" && model === "gemini-3.1-pro-preview"
      ? "google"
      : provider === "external" && model.startsWith("claude-")
        ? "anthropic"
        : provider === "external"
          ? "openai"
          : "internal",
    contextLength: 1_000_000,
    maxOutputTokens: 128_000,
    canStructuredOutput: true,
    canReasoningParam: false,
    structuredOutputMode: "json_schema",
    runtimePolicy: {
      temperature: 0,
      reasoningEffort: null,
      requestTimeoutMs: 180_000,
    },
    supportedRequestParams: ["max_tokens", "temperature", "response_format"],
  };
}

function endpointFor(
  provider: AiModelTarget["provider"],
  model: string,
): string {
  if (provider !== "external") {
    return `/internal/${model}/v1/chat/completions`;
  }

  if (model === "gemini-3.1-pro-preview") {
    return "/google/v1beta/models/gemini-3.1-pro-preview:generateContent";
  }
  if (model === "grok-4") {
    return "/xai/v1/chat/completions";
  }

  return "/chat/completions";
}
