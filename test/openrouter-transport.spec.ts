import { AI_CANONICAL_MODEL_BY_ID, AI_CHAT_COMPLETION_ENDPOINTS, AI_MODEL_CAPABILITIES, OPENROUTER_MODEL_IDS } from "../src/core/module-ai/analysis/constants/ai-completions/ai-completions.constants";
import { VlmApiClientService } from "../src/core/module-ai/vlm/services/vlm-api-client/vlm-api-client.service";
import type { AppConfigService } from "../src/shared/config/services/app-config/app-config.service";
import type { AppMetricsService } from "../src/shared/observability/services/app-metrics/app-metrics.service";
import type { StructuredLoggerService } from "../src/shared/observability/services/structured-logger/structured-logger.service";

describe("OpenRouter transport", () => {
  afterEach(() => jest.restoreAllMocks());

  it("maps every selectable model to a namespaced chat model", () => {
    expect(Object.keys(OPENROUTER_MODEL_IDS).sort()).toEqual(Object.keys(AI_MODEL_CAPABILITIES).sort());
    for (const [id, slug] of Object.entries(OPENROUTER_MODEL_IDS)) {
      expect(slug).toMatch(/^[\w.-]+\/[\w.-]+$/);
      expect(AI_CANONICAL_MODEL_BY_ID[slug]).toBe(id);
      expect(AI_CHAT_COMPLETION_ENDPOINTS[id]).toBe("/chat/completions");
      expect(AI_MODEL_CAPABILITIES[id]?.endpointKind).toBe("openai_chat_completions");
    }
  });

  it("sends image evidence in chat format and reads the returned observation and usage", async () => {
    const fetcher = jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
      choices: [{ message: { content: "A confirmation dialog is open." } }],
      usage: { prompt_tokens: 32, completion_tokens: 6 },
    }));
    const client = new VlmApiClientService(
      { ai: { baseUrl: "https://openrouter.ai/api/v1", token: "fixture" }, vlm: { model: "google/gemini-2.5-flash", requestTimeoutMs: 1000 } } as AppConfigService,
      { observedExternal: jest.fn() } as unknown as AppMetricsService,
      { info: jest.fn() } as unknown as StructuredLoggerService,
    );
    const result = await client.generate({
      sessionId: "session", scopeId: "scope", rootKey: "SOVA-1", language: "en",
      assets: [{
        hash: "test", mimeType: "image/png", bytes: 1, base64: "AA==", storage: "local",
        fileName: "test.png", localPath: null, objectKey: null, publicUrl: null,
        source: { sourceId: "image", parentSourceId: "issue", taskKey: "SOVA-1", sourceType: "screenshot",
          url: "", name: "test.png", contentType: "image/png", declaredSizeBytes: 1, contextLabel: null, contextText: null },
      }],
    });
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer fixture");
    const body = JSON.parse(String(options?.body));
    expect(body.model).toBe("google/gemini-2.5-flash");
    expect(body.messages[0].content[1]).toEqual({ type: "image_url", image_url: { url: "data:image/png;base64,AA==" } });
    expect(result).toMatchObject({ ok: true, inputTokens: 32, outputTokens: 6, responseText: "A confirmation dialog is open." });
  });
});
