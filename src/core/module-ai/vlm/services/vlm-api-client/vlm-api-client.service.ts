import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type {
  VlmApiResponse,
  VlmGenerateRequest,
  VlmGenerateResult,
} from "../../types/vlm-api/vlm-api.types";

@Injectable()
export class VlmApiClientService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly metrics: AppMetricsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async generate(input: VlmGenerateRequest): Promise<VlmGenerateResult> {
    const startedAt = Date.now();
    const requestId = `sova-vlm-${input.sessionId}-${Date.now()}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.vlm.requestTimeoutMs);

    try {
      const response = await fetch(this.config.ai.baseUrl + "/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.config.ai.token}`, "Content-Type": "application/json" },
        redirect: "error",
        body: JSON.stringify(this.dialog(input)),
        signal: controller.signal,
      });
      const body = await this.safeJson(response);
      const result = this.normalize(response.status, requestId, body);

      this.recordResult(result, input, startedAt);
      return result;
    } catch (error) {
      const code =
        error instanceof Error && error.name === "AbortError"
          ? "VLM_REQUEST_TIMEOUT"
          : "VLM_REQUEST_FAILED";
      const result: VlmGenerateResult = {
        ok: false,
        requestId,
        code,
        safeMessage: "VLM request failed; analysis continues without this visual source",
        rawStatusCode: null,
      };
      this.recordResult(result, input, startedAt);
      return result;
    } finally {
      clearTimeout(timeout);
    }
  }

  private dialog(input: VlmGenerateRequest): Record<string, unknown> {
    return {
      model: this.config.vlm.model,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: this.prompt(input),
            },
            ...input.assets.map((asset) => ({
              type: "image_url",
              image_url: {
                url: `data:${asset.mimeType};base64,${asset.base64}`,
              },
            })),
          ],
        },
      ],
    };
  }

  private prompt(input: VlmGenerateRequest): string {
    const sourceContext = this.sourceContext(input);

    if (input.language === "en") {
      return [
        "Analyze the images as visual evidence for requirements review.",
        `Root task key: ${input.rootKey}.`,
        sourceContext,
        "Pay special attention to visual annotations: red boxes, red lines, arrows, crossed-out areas, highlights, callouts, deletion marks, and hand-made review notes.",
        "If the nearby source text says what must be changed, connect that text with the visual annotation. Example: if the text says that a logo must be removed and the image has a red arrow/cross over a logo, explicitly say that the logo is marked for removal.",
        "Return a concise factual summary. Mention visible UI states, text, visual annotations, requested changes, risks, business rules, and open questions if they are visible.",
        "Do not invent details that are not visible.",
      ].join("\n");
    }

    return [
      "Проанализируй изображения как визуальный источник для проверки требований.",
      `Ключ root-задачи: ${input.rootKey}.`,
      sourceContext,
      "Особое внимание уделяй визуальным аннотациям: красным рамкам, красным линиям, стрелкам, зачёркнутым областям, выделениям, callout-пометкам, меткам удаления и ревью-правкам поверх изображения.",
      "Если рядом с картинкой есть текст источника, свяжи этот текст с визуальной аннотацией. Например: если в комментарии написано, что лого нужно убрать, и на изображении лого отмечено стрелкой/зачёркиванием, прямо напиши, что лого помечено к удалению.",
      "Верни краткое фактическое наблюдение: что видно, какие UI-состояния, текст, визуальные пометки, требуемые изменения, риски, бизнес-правила и открытые вопросы можно извлечь.",
      "Не выдумывай детали, которых нет на изображении.",
    ].join("\n");
  }

  private sourceContext(input: VlmGenerateRequest): string {
    const lines = input.assets.flatMap((asset, index) => [
      `Image ${index + 1}:`,
      `- taskKey: ${asset.source.taskKey}`,
      `- sourceType: ${asset.source.sourceType}`,
      `- fileName: ${asset.source.name}`,
      `- sourceContext: ${asset.source.contextLabel ?? "not provided"}`,
      asset.source.contextText
        ? `- nearbySourceText: ${asset.source.contextText}`
        : "- nearbySourceText: not provided",
    ]);

    return ["VISUAL_SOURCE_CONTEXT:", ...lines].join("\n");
  }

  private async safeJson(response: Response): Promise<VlmApiResponse> {
    try {
      return (await response.json()) as VlmApiResponse;
    } catch {
      return { error: "invalid_json" };
    }
  }

  private normalize(
    status: number,
    requestId: string,
    body: VlmApiResponse,
  ): VlmGenerateResult {
    const text = body.choices?.[0]?.message?.content?.trim();
    if (status >= 200 && status < 300 && text) {
      return {
        ok: true,
        requestId,
        responseText: text,
        extractedText: null,
        inputTokens: body.usage?.prompt_tokens ?? null,
        outputTokens: body.usage?.completion_tokens ?? null,
        rawStatusCode: status,
      };
    }

    return {
      ok: false,
      requestId,
      code: status >= 200 && status < 300 ? "VLM_EMPTY_RESPONSE" : `VLM_HTTP_${status}`,
      safeMessage: "VLM did not return a usable visual observation",
      rawStatusCode: status,
    };
  }

  private recordResult(
    result: VlmGenerateResult,
    input: VlmGenerateRequest,
    startedAt: number,
  ): void {
    const outcome = result.ok ? "success" : "failure";
    this.metrics.observedExternal("vlm", outcome, (Date.now() - startedAt) / 1000);
    if (!result.ok) this.metrics.failedExternal("vlm", result.code);

    this.logger[result.ok ? "info" : "warn"]("VLM visual request completed", {
      module: "core/module-ai/vlm",
      operation: "vlm_generate",
      sessionId: input.sessionId,
      scopeId: input.scopeId,
      rootKey: input.rootKey,
      requestId: result.requestId,
      status: outcome,
      imagesCount: input.assets.length,
      totalImageBytes: input.assets.reduce((sum, asset) => sum + asset.bytes, 0),
      rawStatusCode: result.rawStatusCode,
      code: result.ok ? null : result.code,
    });
  }
}
