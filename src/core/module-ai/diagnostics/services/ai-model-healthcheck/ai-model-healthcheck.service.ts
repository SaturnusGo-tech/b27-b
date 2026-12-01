import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import {
  AI_CANONICAL_MODEL_BY_ID,
  AI_CHAT_COMPLETION_ENDPOINTS,
  AI_MODEL_CAPABILITIES,
} from "../../../analysis/constants/ai-completions/ai-completions.constants";
import { buildAiCompletionRequestBody } from "../../../analysis/services/ai-chat-completion-request-builder/ai-completion-request-body.factory";
import {
  AI_EXTERNAL_AUTO_MODEL_ID,
  AI_INTERNAL_AUTO_MODEL_ID,
} from "../../../analysis/constants/ai-model-selection/ai-model-selection.constants";
import type {
  AiModelCapabilities,
  AiModelTarget,
} from "../../../analysis/types/ai-completions/ai-completions.types";
import type {
  AiModelHealthcheckStatus,
  AiModelHealthcheckSummary,
} from "../../types/analysis-problem.types";
import { AnalysisProblemClassifierService } from "../analysis-problem-classifier/analysis-problem-classifier.service";
import { AnalysisProblemRegistryService } from "../analysis-problem-registry/analysis-problem-registry.service";
import { AiProviderBackpressureService } from "../ai-provider-backpressure/ai-provider-backpressure.service";
import type { AiProviderBackpressureKind, AiProviderBackpressureState } from "../ai-provider-backpressure/ai-provider-backpressure.service";

const HEALTHCHECK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: { ok: { type: "boolean", const: true } },
  required: ["ok"],
} as const;

@Injectable()
export class AiModelHealthcheckService implements OnModuleInit, OnModuleDestroy {
  private interval: NodeJS.Timeout | null = null;
  private isRunning = false;
  private lastStartedAt = 0;
  private readonly statuses = new Map<string, AiModelHealthcheckStatus>();

  public constructor(
    private readonly config: AppConfigService,
    private readonly logger: StructuredLoggerService,
    private readonly classifier: AnalysisProblemClassifierService,
    private readonly registry: AnalysisProblemRegistryService,
    private readonly backpressure: AiProviderBackpressureService,
  ) {}

  onModuleInit(): void {
    if (!this.config.aiDiagnostics.enabled) return;

    if (this.config.aiDiagnostics.onStartupEnabled) {
      void this.refresh("startup");
    }

    this.interval = setInterval(
      () => void this.refresh("interval"),
      this.config.aiDiagnostics.intervalMs,
    );
    this.interval.unref?.();
  }

  onModuleDestroy(): void {
    if (this.interval) clearInterval(this.interval);
  }

  refreshIfStale(): void {
    if (!this.config.aiDiagnostics.enabled) return;
    const staleAt = Date.now() - this.config.aiDiagnostics.intervalMs;
    if (this.lastStartedAt > staleAt || this.isRunning) return;
    void this.refresh("api_read");
  }

  async refresh(reason: string): Promise<void> {
    if (this.isRunning) return;

    this.isRunning = true;
    this.lastStartedAt = Date.now();

    try {
      await this.probeModels(this.models(), reason);
    } finally {
      this.isRunning = false;
    }
  }

  snapshot(): AiModelHealthcheckSummary {
    const models = this.models().map((model) => {
      const canonicalModel = resolveCanonicalModel(model);
      return this.statuses.get(canonicalModel) ?? this.notRunStatus(canonicalModel);
    });

    return {
      generatedAt: new Date().toISOString(),
      running: this.isRunning,
      okCount: models.filter((status) => status.ok).length,
      failedCount: models.filter((status) => !status.ok).length,
      models,
    };
  }

  private async probeModels(
    models: readonly string[],
    reason: string,
  ): Promise<void> {
    const queue = [...models];
    const workers = Array.from(
      { length: Math.min(this.config.aiDiagnostics.concurrency, queue.length) },
      async () => {
        while (queue.length > 0) {
          const model = queue.shift();
          if (!model) return;
          await this.probe(model, reason);
        }
      },
    );

    await Promise.all(workers);
  }

  private async probe(model: string, reason: string): Promise<void> {
    const canonicalModel = resolveCanonicalModel(model);
    const capabilities = resolveKnownCapabilities(canonicalModel);
    const problemId = `health:ai:${canonicalModel}`;
    const startedAt = Date.now();

    if (!capabilities) {
      this.recordUnavailableFailure(
        problemId,
        canonicalModel,
        reason,
        Date.now() - startedAt,
      );
      return;
    }

    const endpoint = this.endpoint(canonicalModel, capabilities);
    const activeBackpressure = this.backpressure.activeStateFor(
      capabilities.providerScope,
      canonicalModel,
    );
    if (activeBackpressure) {
      this.recordBackpressureSuppressed(
        problemId,
        canonicalModel,
        endpoint,
        capabilities,
        activeBackpressure,
        reason,
        Date.now() - startedAt,
      );
      return;
    }

    try {
      const response = await fetch(`${this.config.ai.baseUrl}${endpoint}`, {
        method: "POST",
        signal: AbortSignal.timeout(this.config.aiDiagnostics.timeoutMs),
        headers: {
          Authorization: this.authorizationHeader(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(this.requestBody(canonicalModel, capabilities)),
      });

      const responseText = await response.text().catch(() => "");

      if (!response.ok) {
        this.recordHttpFailure(
          problemId,
          canonicalModel,
          endpoint,
          response,
          responseText,
          reason,
          Date.now() - startedAt,
          response.headers.get("retry-after"),
        );
        return;
      }

      if (!this.isHealthyResponse(responseText)) {
        this.recordContractFailure(
          problemId,
          canonicalModel,
          endpoint,
          responseText,
          reason,
          Date.now() - startedAt,
        );
        return;
      }

      this.registry.resolve(problemId);
      this.recordStatus({
        model: canonicalModel,
        providerScope: capabilities.providerScope,
        endpoint,
        ok: true,
        checkedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        statusCode: response.status,
        code: null,
        failureKind: null,
        message: null,
        reason,
      });
      this.logger.info("AI model healthcheck completed", {
        operation: "ai_model_healthcheck",
        model: canonicalModel,
        status: "ok",
        reason,
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      this.recordErrorFailure(
        problemId,
        canonicalModel,
        endpoint,
        capabilities,
        error,
        reason,
        Date.now() - startedAt,
      );
    }
  }

  private recordUnavailableFailure(
    problemId: string,
    model: string,
    reason: string,
    durationMs: number,
  ): void {
    this.recordStatus({
      model,
      providerScope: "external",
      endpoint: "",
      ok: false,
      checkedAt: new Date().toISOString(),
      durationMs,
      statusCode: null,
      code: "AI_MODEL_HEALTHCHECK_MODEL_UNAVAILABLE",
      failureKind: "model_unavailable",
      message: `Модель ${model} отсутствует в разрешённой матрице Sova.`,
      reason,
    });

    this.registry.recordAiHealthFailure({
      id: problemId,
      source: "ai_healthcheck",
      severity: "critical",
      title: "Модель не входит в разрешённую матрицу",
      message: `Модель ${model} отсутствует в разрешённой матрице Sova.`,
      code: "AI_MODEL_HEALTHCHECK_MODEL_UNAVAILABLE",
      model,
      provider: null,
      role: null,
      statusCode: null,
      details: { reason },
    });
  }

  private recordHttpFailure(
    problemId: string,
    model: string,
    endpoint: string,
    response: Response,
    responseText: string,
    reason: string,
    durationMs: number,
    retryAfter: string | null,
  ): void {
    const body = safePreview(responseText);
    const capabilities = resolveCapabilities(model);
    const backpressure = this.backpressure.recordHealthcheckHttpFailure({
      model,
      providerScope: capabilities.providerScope,
      statusCode: response.status,
      body,
      retryAfter,
    });
    const code = this.httpFailureCode(response.status, backpressure?.kind ?? null);
    const failureKind = this.httpFailureKind(response.status, backpressure?.kind ?? null);
    const title = this.classifier.titleForHealth(response.status, body);

    this.recordStatus({
      model,
      providerScope: capabilities.providerScope,
      endpoint,
      ok: false,
      checkedAt: new Date().toISOString(),
      durationMs,
      statusCode: response.status,
      code,
      failureKind,
      message: `Healthcheck ${model} вернул HTTP ${response.status}.`,
      reason,
    });

    this.registry.recordAiHealthFailure({
      id: problemId,
      source: "ai_healthcheck",
      severity: this.classifier.severity(response.status, body),
      title,
      message: `Healthcheck ${model} вернул HTTP ${response.status}.`,
      code,
      model,
      provider: null,
      role: null,
      statusCode: response.status,
      details: {
        reason,
        upstreamBodyPreview: body,
        upstreamRetryAfter: retryAfter,
        providerBackpressureKind: backpressure?.kind ?? null,
        providerBackpressureBlockedUntil: backpressure?.blockedUntil ?? null,
      },
    });
  }

  private recordBackpressureSuppressed(
    problemId: string,
    model: string,
    endpoint: string,
    capabilities: AiModelCapabilities,
    backpressure: AiProviderBackpressureState,
    reason: string,
    durationMs: number,
  ): void {
    const code = this.backpressureSuppressedCode(backpressure.kind);
    const message = `Healthcheck ${model} пропущен до ${backpressure.blockedUntil}: ${backpressure.message}.`;

    this.recordStatus({
      model,
      providerScope: capabilities.providerScope,
      endpoint,
      ok: false,
      checkedAt: new Date().toISOString(),
      durationMs,
      statusCode: backpressure.statusCode,
      code,
      failureKind: "backpressure_suppressed",
      message,
      reason,
    });

    this.registry.recordAiHealthFailure({
      id: problemId,
      source: "ai_healthcheck",
      severity: "critical",
      title: this.backpressureSuppressedTitle(backpressure.kind),
      message,
      code,
      model,
      provider: null,
      role: null,
      statusCode: backpressure.statusCode,
      details: {
        reason,
        providerBackpressureKind: backpressure.kind,
        providerBackpressureReason: backpressure.reason,
        providerBackpressureBlockedUntil: backpressure.blockedUntil,
      },
    });
  }


  private backpressureSuppressedCode(kind: AiProviderBackpressureKind): string {
    if (kind === "quota_exhausted") {
      return "AI_MODEL_HEALTHCHECK_SUPPRESSED_BY_PROVIDER_QUOTA";
    }
    if (kind === "transport_unavailable") {
      return "AI_MODEL_HEALTHCHECK_SUPPRESSED_BY_PROVIDER_TRANSPORT";
    }
    return "AI_MODEL_HEALTHCHECK_SUPPRESSED_BY_RATE_LIMIT";
  }

  private backpressureSuppressedTitle(kind: AiProviderBackpressureKind): string {
    if (kind === "quota_exhausted") {
      return "Healthcheck остановлен из-за квоты AI provider";
    }
    if (kind === "transport_unavailable") {
      return "Healthcheck остановлен из-за недоступности AI provider из backend runtime";
    }
    return "Healthcheck остановлен из-за rate limit AI provider";
  }

  private httpFailureCode(
    status: number,
    backpressureKind: AiProviderBackpressureKind | null,
  ): string {
    if (backpressureKind === "quota_exhausted") {
      return "AI_MODEL_HEALTHCHECK_QUOTA_EXHAUSTED";
    }
    if (backpressureKind === "rate_limited") {
      return "AI_MODEL_HEALTHCHECK_RATE_LIMITED";
    }
    if (backpressureKind === "transport_unavailable") {
      return "AI_MODEL_HEALTHCHECK_PROVIDER_TRANSPORT_UNAVAILABLE";
    }
    if (status === 404) return "AI_MODEL_HEALTHCHECK_ENDPOINT_NOT_FOUND";
    if (status === 400) return "AI_MODEL_HEALTHCHECK_REQUEST_UNSUPPORTED";
    return "AI_MODEL_HEALTHCHECK_FAILED";
  }

  private httpFailureKind(
    status: number,
    backpressureKind: AiProviderBackpressureKind | null,
  ): AiModelHealthcheckStatus["failureKind"] {
    if (backpressureKind === "quota_exhausted") return "quota_exhausted";
    if (backpressureKind === "rate_limited") return "rate_limited";
    if (backpressureKind === "transport_unavailable") return "network";
    if (status === 404) return "endpoint_not_found";
    if (status === 400) return "unsupported_request";
    return "provider_http";
  }

  private recordContractFailure(
    problemId: string,
    model: string,
    endpoint: string,
    responseText: string,
    reason: string,
    durationMs: number,
  ): void {
    const capabilities = resolveCapabilities(model);
    const body = safePreview(responseText);

    this.recordStatus({
      model,
      providerScope: capabilities.providerScope,
      endpoint,
      ok: false,
      checkedAt: new Date().toISOString(),
      durationMs,
      statusCode: 200,
      code: "AI_MODEL_HEALTHCHECK_CONTRACT_INVALID",
      failureKind: "contract_failure",
      message: `Healthcheck ${model} не вернул {"ok": true}.`,
      reason,
    });

    this.registry.recordAiHealthFailure({
      id: problemId,
      source: "ai_healthcheck",
      severity: "critical",
      title: "Healthcheck модели нарушил JSON-контракт",
      message: `Healthcheck ${model} не вернул {"ok": true}.`,
      code: "AI_MODEL_HEALTHCHECK_CONTRACT_INVALID",
      model,
      provider: null,
      role: null,
      statusCode: 200,
      details: { reason, upstreamBodyPreview: body },
    });
  }

  private recordErrorFailure(
    problemId: string,
    model: string,
    endpoint: string,
    capabilities: AiModelCapabilities,
    error: unknown,
    reason: string,
    durationMs: number,
  ): void {
    const details = extractErrorDetails(error);
    const failureKind = this.healthcheckErrorKind(details);
    const backpressure = failureKind === "network" || failureKind === "timeout"
      ? this.backpressure.recordHealthcheckTransportFailure({
          model,
          providerScope: capabilities.providerScope,
          details,
        })
      : null;
    const message = healthcheckErrorMessage(details, error);

    this.recordStatus({
      model,
      providerScope: capabilities.providerScope,
      endpoint,
      ok: false,
      checkedAt: new Date().toISOString(),
      durationMs,
      statusCode: null,
      code: backpressure
        ? "AI_MODEL_HEALTHCHECK_PROVIDER_TRANSPORT_UNAVAILABLE"
        : "AI_MODEL_HEALTHCHECK_ERROR",
      failureKind,
      message,
      reason,
    });

    this.registry.recordAiHealthFailure({
      id: problemId,
      source: "ai_healthcheck",
      severity: "critical",
      title: this.classifier.titleForHealthError(details),
      message,
      code: backpressure
        ? "AI_MODEL_HEALTHCHECK_PROVIDER_TRANSPORT_UNAVAILABLE"
        : "AI_MODEL_HEALTHCHECK_ERROR",
      model,
      provider: null,
      role: null,
      statusCode: null,
      details: {
        reason,
        ...details,
        providerBackpressureKind: backpressure?.kind ?? null,
        providerBackpressureReason: backpressure?.reason ?? null,
        providerBackpressureBlockedUntil: backpressure?.blockedUntil ?? null,
      },
    });
  }

  private models(): readonly string[] {
    const explicit = this.config.aiDiagnostics.models;
    if (explicit.length > 0) return this.filterByProviderScope(unique(explicit));

    return this.filterByProviderScope(unique([
      this.config.ai.externalModelId,
      this.config.ai.externalAcceptanceModelId,
      ...this.config.ai.externalAcceptanceModelIds,
      ...this.config.ai.externalSovereignModelIds,
      ...this.config.ai.externalReviewModelIds,
      ...this.config.ai.externalTestCasesModelIds,
      ...this.config.ai.externalQaSummaryModelIds,
      ...this.config.ai.externalBusinessDocumentationModelIds,
      ...this.config.ai.externalFinalReviewModelIds,
      this.config.ai.internalModelId,
      ...this.config.ai.internalSovereignModelIds,
      ...this.config.ai.internalReviewModelIds,
      ...this.config.ai.internalTestCasesModelIds,
      this.config.ai.internalReviewModelId,
      this.config.ai.internalTestCasesModelId,
      this.config.ai.internalFallbackModelId,
    ]));
  }

  private filterByProviderScope(models: readonly string[]): readonly string[] {
    const scope = this.config.aiDiagnostics.providerScope;
    if (scope === "all") return models;

    return models.filter((model) => {
      const capabilities = resolveKnownCapabilities(resolveCanonicalModel(model));
      return capabilities?.providerScope === scope;
    });
  }

  private requestBody(
    model: string,
    capabilities: AiModelCapabilities,
  ): Record<string, unknown> {
    const target = this.healthcheckTarget(model, capabilities);

    return buildAiCompletionRequestBody({
      request: {
        schemaName: "sova_ai_healthcheck",
        schema: HEALTHCHECK_SCHEMA,
        prompt: "Верни JSON {\"ok\": true}.",
      },
      target,
      maxOutputTokensLimit: 16,
    }) as Record<string, unknown>;
  }

  private healthcheckTarget(
    model: string,
    capabilities: AiModelCapabilities,
  ): AiModelTarget {
    const endpoint = this.endpoint(model, capabilities);
    const supportsReasoning =
      capabilities.supportedRequestParams.includes("reasoning") ||
      capabilities.supportedRequestParams.includes("reasoning_effort");

    return {
      provider: capabilities.providerScope,
      role: "sovereign",
      model,
      canonicalModel: model,
      endpoint,
      endpointKind: capabilities.endpointKind,
      vendor: capabilities.vendor,
      contextLength: capabilities.contextLength,
      maxOutputTokens: 16,
      canStructuredOutput: capabilities.structuredOutputMode === "json_schema",
      canReasoningParam: supportsReasoning,
      structuredOutputMode: capabilities.structuredOutputMode,
      runtimePolicy: {
        temperature: 0,
        reasoningEffort: supportsReasoning
          ? capabilities.defaultReasoningEffort ?? "high"
          : null,
        requestTimeoutMs: this.config.aiDiagnostics.timeoutMs,
      },
      supportedRequestParams: capabilities.supportedRequestParams,
      ...(capabilities.providerScope === "external"
        ? { outboundAnonymizationMode: "preserve_context_semantics" as const }
        : {}),
    };
  }

  private endpoint(model: string, _capabilities: AiModelCapabilities): string {
    return AI_CHAT_COMPLETION_ENDPOINTS[model] ?? "";
  }

  private healthcheckErrorKind(
    details: Readonly<Record<string, string | number | boolean | null>>,
  ): "network" | "timeout" | "provider_http" {
    const name = String(details.errorName ?? "").toLowerCase();
    const message = String(details.errorMessage ?? "").toLowerCase();
    const code = String(details.causeCode ?? details.code ?? "").toLowerCase();

    if (name.includes("abort") || message.includes("timeout")) {
      return "timeout";
    }

    if (
      code.includes("enotfound") ||
      code.includes("econnreset") ||
      code.includes("econnrefused") ||
      code.includes("ehostunreach") ||
      code.includes("enetunreach") ||
      code.includes("eai_again") ||
      code.includes("etimedout") ||
      code.includes("und_err_connect_timeout") ||
      message.includes("network") ||
      message.includes("dns")
    ) {
      return "network";
    }

    return "provider_http";
  }

  private authorizationHeader(): string {
    return `Bearer ${this.config.ai.token}`;
  }

  private recordStatus(status: AiModelHealthcheckStatus): void {
    this.statuses.set(status.model, status);
  }

  private notRunStatus(model: string): AiModelHealthcheckStatus {
    const canonicalModel = resolveCanonicalModel(model);
    const capabilities = resolveKnownCapabilities(canonicalModel);
    if (!capabilities) {
      return {
        model: canonicalModel,
        providerScope: "external",
        endpoint: "",
        ok: false,
        checkedAt: null,
        durationMs: null,
        statusCode: null,
        code: "AI_MODEL_HEALTHCHECK_MODEL_UNAVAILABLE",
        failureKind: "model_unavailable",
        message: "Модель отсутствует в разрешённой матрице Sova.",
        reason: null,
      };
    }

    return {
      model: canonicalModel,
      providerScope: capabilities.providerScope,
      endpoint: this.endpoint(canonicalModel, capabilities),
      ok: false,
      checkedAt: null,
      durationMs: null,
      statusCode: null,
      code: "AI_MODEL_HEALTHCHECK_NOT_RUN",
      failureKind: null,
      message: "Healthcheck модели ещё не выполнялся.",
      reason: null,
    };
  }

  private isHealthyResponse(responseText: string): boolean {
    const parsed = tryParseJson(responseText.trim());
    const healthObject = extractHealthObject(parsed) ??
      extractHealthObjectFromText(responseText);

    return isRecord(healthObject) && healthObject.ok === true;
  }
}

function unique(values: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const model = resolveCanonicalModel(value.trim());
    if (
      !model ||
      model === AI_INTERNAL_AUTO_MODEL_ID ||
      model === AI_EXTERNAL_AUTO_MODEL_ID ||
      seen.has(model)
    ) {
      continue;
    }

    seen.add(model);
    result.push(model);
  }

  return result;
}

function safePreview(value: string): string {
  return value.length > 800 ? `${value.slice(0, 800)}...` : value;
}

function extractErrorDetails(
  error: unknown,
): Record<string, string | number | boolean | null> {
  const details: Record<string, string | number | boolean | null> = {};

  if (error instanceof Error) {
    details.errorName = error.name || "Error";
    details.errorMessage = safePreview(error.message);
    Object.assign(details, extractCauseDetails(error.cause));
    return details;
  }

  if (typeof error === "string") {
    return { errorMessage: safePreview(error) };
  }

  return { errorMessage: safePreview(String(error)) };
}

function healthcheckErrorMessage(
  details: Readonly<Record<string, string | number | boolean | null>>,
  error: unknown,
): string {
  const causeCode = typeof details.causeCode === "string"
    ? details.causeCode
    : null;
  const causeMessage = typeof details.causeMessage === "string"
    ? details.causeMessage
    : null;

  if (causeCode && causeMessage) {
    return `${causeCode}: ${causeMessage}`;
  }

  if (causeMessage) {
    return causeMessage;
  }

  if (typeof details.errorMessage === "string") {
    return details.errorMessage;
  }

  return safePreview(String(error));
}

function extractCauseDetails(
  cause: unknown,
): Record<string, string | number | boolean | null> {
  if (!cause) {
    return {};
  }

  if (cause instanceof Error) {
    return {
      causeName: cause.name || "Error",
      causeMessage: safePreview(cause.message),
      ...extractCauseFields(cause as unknown as Record<string, unknown>),
    };
  }

  if (typeof cause === "object") {
    return extractCauseFields(cause as Record<string, unknown>);
  }

  return { causeMessage: safePreview(String(cause)) };
}

function extractCauseFields(
  value: Readonly<Record<string, unknown>>,
): Record<string, string | number | boolean | null> {
  const details: Record<string, string | number | boolean | null> = {};

  for (const key of ["code", "errno", "syscall", "address", "port"] as const) {
    const field = value[key];
    if (
      typeof field === "string" ||
      typeof field === "number" ||
      typeof field === "boolean"
    ) {
      details[`cause${capitalize(key)}`] = field;
    }
  }

  return details;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function resolveCanonicalModel(model: string): string {
  return AI_CANONICAL_MODEL_BY_ID[model] ?? model;
}

function resolveCapabilities(model: string): AiModelCapabilities {
  return resolveKnownCapabilities(model) ?? {
    providerScope: "internal",
    vendor: "internal",
    endpointKind: "internal_openai_compatible",
    contextLength: 256_000,
    maxOutputTokens: 16_000,
    reasoningProfile: "fallback",
    structuredOutputMode: "json_schema",
    recommendedFor: ["general_analysis"],
    defaultTemperature: 0,
    defaultReasoningEffort: "medium",
    supportedRequestParams: ["max_tokens", "temperature", "response_format"],
  };
}

function resolveKnownCapabilities(model: string): AiModelCapabilities | null {
  return AI_MODEL_CAPABILITIES[resolveCanonicalModel(model)] ?? null;
}


function extractHealthObject(value: unknown): unknown | null {
  if (!isRecord(value)) {
    return null;
  }

  if (isRecord(value.response)) {
    return extractHealthObject(value.response);
  }

  if (isRecord(value.parsed)) {
    return value.parsed;
  }

  const choices = Array.isArray(value.choices) ? value.choices : [];
  const message = isRecord(choices[0]) && isRecord(choices[0].message)
    ? choices[0].message
    : null;

  if (message && isRecord(message.parsed)) {
    return message.parsed;
  }

  const choiceContent = message ? message.content : undefined;
  const contentHealth = extractHealthObjectFromContent(choiceContent);
  if (contentHealth) {
    return contentHealth;
  }

  const directContentHealth = extractHealthObjectFromContent(value.content);
  if (directContentHealth) {
    return directContentHealth;
  }

  const outputText = typeof value.output_text === "string" ? value.output_text : null;
  if (outputText) {
    return extractHealthObjectFromText(outputText);
  }

  const output = Array.isArray(value.output) ? value.output : [];
  for (const item of output) {
    if (!isRecord(item) || !Array.isArray(item.content)) {
      continue;
    }

    const health = extractHealthObjectFromContent(item.content);
    if (health) {
      return health;
    }
  }

  return null;
}

function extractHealthObjectFromContent(content: unknown): unknown | null {
  if (typeof content === "string") {
    return extractHealthObjectFromText(content);
  }

  if (isRecord(content)) {
    if (isRecord(content.json)) {
      return content.json;
    }

    const text = readTextBlock(content);
    return text ? extractHealthObjectFromText(text) : null;
  }

  if (!Array.isArray(content)) {
    return null;
  }

  for (const block of content) {
    const health = extractHealthObjectFromContent(block);
    if (health) {
      return health;
    }
  }

  return null;
}

function extractHealthObjectFromText(value: string): unknown | null {
  const direct = tryParseJson(value.trim());
  if (isRecord(direct)) {
    return direct;
  }

  const objectStart = value.indexOf("{");
  const objectEnd = value.lastIndexOf("}");
  if (objectStart < 0 || objectEnd <= objectStart) {
    return null;
  }

  const candidate = tryParseJson(value.slice(objectStart, objectEnd + 1));
  return isRecord(candidate) ? candidate : null;
}

function readTextBlock(value: Record<string, unknown>): string | null {
  const text = value.text ?? value.content ?? value.value ?? value.arguments;
  return typeof text === "string" && text.trim() ? text.trim() : null;
}

function tryParseJson(value: string): unknown | null {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
