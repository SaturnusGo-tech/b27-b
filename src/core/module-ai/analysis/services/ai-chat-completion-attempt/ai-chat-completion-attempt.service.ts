import { Injectable } from "@nestjs/common";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisProblemRegistryService } from "../../../diagnostics/services/analysis-problem-registry/analysis-problem-registry.service";
import { AiProviderBackpressureService } from "../../../diagnostics/services/ai-provider-backpressure/ai-provider-backpressure.service";
import { AiProviderReadinessService } from "../../../diagnostics/services/ai-provider-readiness/ai-provider-readiness.service";
import { AI_COMPLETIONS_PROVIDER } from "../../constants/ai-completions/ai-completions.constants";
import type {
  AiModelTarget,
  AiStructuredOutputRequest,
  AiStructuredOutputResult,
} from "../../types/ai-completions/ai-completions.types";
import { AiChatCompletionFailureService } from "../ai-chat-completion-failure/ai-chat-completion-failure.service";
import type { AiCompletionFailure } from "../ai-chat-completion-failure/ai-chat-completion-failure.service";
import { AiChatCompletionRequestBuilderService } from "../ai-chat-completion-request-builder/ai-chat-completion-request-builder.service";
import { AiCompletionOutputParserService } from "../ai-completion-output-parser/ai-completion-output-parser.service";
import { AiOutboundPromptAnonymizerService } from "../ai-outbound-prompt-anonymizer/ai-outbound-prompt-anonymizer.service";
import { isAiProviderTransportUnavailable } from "../ai-provider-error-policy/ai-provider-error-policy";
import { readAiChatCompletionErrorMetadata } from "./error-metadata/ai-chat-completion-error-metadata.reader";
import { prepareAiChatCompletionOutboundInput } from "./outbound-boundary/ai-chat-completion-outbound-boundary";
import { readAiChatCompletionPayload } from "./response-reader/ai-chat-completion-response.reader";

@Injectable()
export class AiChatCompletionAttemptService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly metrics: AppMetricsService,
    private readonly logger: StructuredLoggerService,
    private readonly parser: AiCompletionOutputParserService,
    private readonly anonymizer: AiOutboundPromptAnonymizerService,
    private readonly failure: AiChatCompletionFailureService,
    private readonly requestBuilder: AiChatCompletionRequestBuilderService,
    private readonly problems: AnalysisProblemRegistryService,
    private readonly backpressure: AiProviderBackpressureService,
    private readonly readiness: AiProviderReadinessService,
  ) {}

  async execute(
    input: AiStructuredOutputRequest,
    target: AiModelTarget,
    attempt: number,
    attemptsTotal: number,
    signal?: AbortSignal,
  ): Promise<AiStructuredOutputResult> {
    const startedAt = Date.now();
    const controller = new AbortController();
    const abortFromCaller = (): void => controller.abort(signal?.reason);
    if (signal?.aborted) {
      abortFromCaller();
    } else {
      signal?.addEventListener("abort", abortFromCaller, { once: true });
    }
    const timeout = setTimeout(
      () => controller.abort(),
      target.runtimePolicy.requestTimeoutMs,
    );

    try {
      const result = await this.requestWithTransportRetry(
        input,
        target,
        controller,
        attempt,
        attemptsTotal,
      );
      this.recordSuccess(startedAt, input, target, attempt, attemptsTotal);
      return result;
    } catch (error) {
      const normalized = this.failure.normalize(error);
      if (signal?.aborted) {
        throw normalized;
      }
      this.recordFailure(
        startedAt,
        input,
        target,
        normalized,
        attempt,
        attemptsTotal,
      );
      throw normalized;
    } finally {
      signal?.removeEventListener("abort", abortFromCaller);
      clearTimeout(timeout);
    }
  }

  private async requestWithTransportRetry(
    input: AiStructuredOutputRequest,
    target: AiModelTarget,
    controller: AbortController,
    attempt: number,
    attemptsTotal: number,
  ): Promise<AiStructuredOutputResult> {
    const maxAttempts = Math.max(1, this.config.ai.transportRetryAttempts);

    for (
      let transportAttempt = 1;
      transportAttempt <= maxAttempts;
      transportAttempt += 1
    ) {
      try {
        return await this.request(input, target, controller);
      } catch (error) {
        const normalized = this.failure.normalize(error);

        if (
          !isAiProviderTransportUnavailable(normalized) ||
          this.shouldBypassTransportRetry(normalized) ||
          transportAttempt >= maxAttempts ||
          controller.signal.aborted
        ) {
          throw normalized;
        }

        const delayMs = this.transportRetryDelayMs(transportAttempt);
        this.logger.warn("AI execution transport retry scheduled", {
          provider: AI_COMPLETIONS_PROVIDER,
          model: target.model,
          canonicalModel: target.canonicalModel,
          mode: target.provider,
          role: target.role,
          endpoint: target.endpoint,
          endpointKind: target.endpointKind,
          vendor: target.vendor,
          code: normalized.code,
          schemaName: input.schemaName,
          promptChars: input.prompt.length,
          chunkId: input.metadata?.chunkId ?? null,
          artifactStreamId: input.metadata?.artifactStreamId ?? null,
          workflowNodeId: input.metadata?.workflowNodeId ?? null,
          attempt,
          attemptsTotal,
          transportAttempt,
          transportAttemptsTotal: maxAttempts,
          delayMs,
          ...(normalized.metadata ?? {}),
        });
        await delay(delayMs, controller.signal);
      }
    }

    throw this.failure.createInvalidResponseError(target);
  }

  private async request(
    input: AiStructuredOutputRequest,
    target: AiModelTarget,
    controller: AbortController,
  ): Promise<AiStructuredOutputResult> {
    await this.revalidateTransportBackpressure(target);
    this.backpressure.assertCanRequest(target);

    const outbound = prepareAiChatCompletionOutboundInput(
      input,
      target,
      this.anonymizer,
    );
    const response = await this.postJson(
      this.url(target.endpoint),
      {
        Authorization: this.authorizationHeader(),
        "Content-Type": "application/json",
        Accept: "application/json",
        "Accept-Encoding": "identity",
      },
      JSON.stringify(this.requestBuilder.build(outbound.input, target)),
      controller.signal,
    );

    if (!response.ok) {
      throw this.failure.createHttpError(
        response.status,
        target,
        await readAiChatCompletionErrorMetadata(response),
      );
    }

    const payload = await readAiChatCompletionPayload(
      response,
      target,
      this.failure,
    );
    const parsed = this.parser.parse(payload);
    this.logger.info("AI execution response parsed", {
      provider: AI_COMPLETIONS_PROVIDER,
      model: target.model,
      canonicalModel: target.canonicalModel,
      mode: target.provider,
      role: target.role,
      endpoint: target.endpoint,
      endpointKind: target.endpointKind,
      vendor: target.vendor,
      schemaName: input.schemaName,
      promptChars: input.prompt.length,
      chunkId: input.metadata?.chunkId ?? null,
      artifactStreamId: input.metadata?.artifactStreamId ?? null,
      workflowNodeId: input.metadata?.workflowNodeId ?? null,
      outputTokens: payload.usage?.output_tokens ?? payload.usage?.completion_tokens ?? null,
      inputTokens: payload.usage?.input_tokens ?? payload.usage?.prompt_tokens ?? null,
      totalTokens: payload.usage?.total_tokens ?? null,
    });
    const restored = this.anonymizer.restore(
      parsed,
      outbound.anonymization.replacements,
    );

    return { output: restored, outboundAudit: outbound.audit };
  }

  private async revalidateTransportBackpressure(target: AiModelTarget): Promise<void> {
    if (target.provider !== "external") return;

    const active = this.backpressure.activeStateFor(target.provider, target.model);
    if (active?.kind !== "transport_unavailable") return;

    await this.readiness.inspectExternalProvider({
      force: true,
      reason: "ai_execution_transport_backpressure_revalidation",
    });
  }

  private shouldBypassTransportRetry(error: AiCompletionFailure): boolean {
    return (
      error.code === "AI_PROVIDER_TRANSPORT_UNAVAILABLE" &&
      (error.metadata?.analysisRetryAction === "defer" ||
        error.metadata?.providerReadinessWait === true)
    );
  }

  private async postJson(
    url: string,
    headers: Readonly<Record<string, string>>,
    body: string,
    signal: AbortSignal,
  ): Promise<Response> {
    return postJsonWithNodeHttp(url, headers, body, signal);
  }

  private recordSuccess(
    startedAt: number,
    input: AiStructuredOutputRequest,
    target: AiModelTarget,
    attempt: number,
    attemptsTotal: number,
  ): void {
    this.metrics.observedExternal(
      AI_COMPLETIONS_PROVIDER,
      "success",
      this.secondsSince(startedAt),
    );
    this.logger.info("AI execution request completed", {
      provider: AI_COMPLETIONS_PROVIDER,
      model: target.model,
      canonicalModel: target.canonicalModel,
      mode: target.provider,
      role: target.role,
      endpoint: target.endpoint,
      endpointKind: target.endpointKind,
      vendor: target.vendor,
      schemaName: input.schemaName,
      promptChars: input.prompt.length,
      chunkId: input.metadata?.chunkId ?? null,
      artifactStreamId: input.metadata?.artifactStreamId ?? null,
      workflowNodeId: input.metadata?.workflowNodeId ?? null,
      attempt,
      attemptsTotal,
      timeoutMs: target.runtimePolicy.requestTimeoutMs,
      reasoningEffort: target.runtimePolicy.reasoningEffort ?? "unsupported",
    });
  }

  private recordFailure(
    startedAt: number,
    input: AiStructuredOutputRequest,
    target: AiModelTarget,
    error: AiCompletionFailure,
    attempt: number,
    attemptsTotal: number,
  ): void {
    this.metrics.observedExternal(
      AI_COMPLETIONS_PROVIDER,
      "failure",
      this.secondsSince(startedAt),
    );
    this.metrics.failedExternal(AI_COMPLETIONS_PROVIDER, error.code);
    this.backpressure.recordRuntimeFailure(target, error);
    this.logger.warn("AI execution request failed", {
      provider: AI_COMPLETIONS_PROVIDER,
      model: target.model,
      canonicalModel: target.canonicalModel,
      mode: target.provider,
      role: target.role,
      endpoint: target.endpoint,
      endpointKind: target.endpointKind,
      vendor: target.vendor,
      code: error.code,
      schemaName: input.schemaName,
      promptChars: input.prompt.length,
      chunkId: input.metadata?.chunkId ?? null,
      artifactStreamId: input.metadata?.artifactStreamId ?? null,
      workflowNodeId: input.metadata?.workflowNodeId ?? null,
      attempt,
      attemptsTotal,
      timeoutMs: target.runtimePolicy.requestTimeoutMs,
      reasoningEffort: target.runtimePolicy.reasoningEffort ?? "unsupported",
      ...(error.metadata ?? {}),
    });
    this.problems.recordAiRuntimeFailure(input, target, error);
  }

  private url(endpoint: string): string {
    return `${this.config.ai.baseUrl}${endpoint}`;
  }

  private transportRetryDelayMs(transportAttempt: number): number {
    return this.config.ai.transportRetryBaseDelayMs * transportAttempt;
  }

  private authorizationHeader(): string {
    return `Bearer ${this.config.ai.token}`;
  }

  private secondsSince(startedAt: number): number {
    return Math.max((Date.now() - startedAt) / 1000, 0);
  }
}

const MAX_AI_RESPONSE_BYTES = 25 * 1024 * 1024;

function postJsonWithNodeHttp(
  url: string,
  headers: Readonly<Record<string, string>>,
  body: string,
  signal: AbortSignal,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError(signal));
      return;
    }

    const endpoint = new URL(url);
    const requestFn = endpoint.protocol === "http:" ? httpRequest : httpsRequest;
    let settled = false;

    const settle = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      callback();
    };

    const onAbort = (): void => {
      const error = abortError(signal);
      request.destroy(error);
      settle(() => reject(error));
    };

    const request = requestFn(
      endpoint,
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (response) => {
        const chunks: Buffer[] = [];
        let totalBytes = 0;

        response.on("data", (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buffer.byteLength;
          if (totalBytes > MAX_AI_RESPONSE_BYTES) {
            const error = new Error(
              `AI provider response exceeded ${MAX_AI_RESPONSE_BYTES} bytes`,
            );
            request.destroy(error);
            settle(() => reject(error));
            return;
          }
          chunks.push(buffer);
        });

        response.on("error", (error) => settle(() => reject(error)));
        response.on("end", () => {
          const responseBody = Buffer.concat(chunks).toString("utf8");
          settle(() => resolve(new Response(responseBody, {
            status: response.statusCode ?? 599,
            statusText: response.statusMessage ?? "",
            headers: responseHeaders(response.headers),
          })));
        });
      },
    );

    request.on("error", (error) => settle(() => reject(error)));
    signal.addEventListener("abort", onAbort, { once: true });
    request.end(body);
  });
}

function responseHeaders(
  source: Readonly<Record<string, number | string | readonly string[] | undefined>>,
): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, String(item));
      }
      continue;
    }
    headers.set(key, String(value));
  }
  return headers;
}

function abortError(signal: AbortSignal): Error {
  if (signal.reason instanceof Error) {
    return signal.reason;
  }
  return new DOMException("The operation was aborted", "AbortError");
}

function delay(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(signal.reason);
  }

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}
