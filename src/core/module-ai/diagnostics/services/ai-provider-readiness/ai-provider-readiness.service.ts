import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { TransientDependencyError } from "../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { AiModelSelection } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";
import { AiProviderBackpressureService } from "../ai-provider-backpressure/ai-provider-backpressure.service";
import type {
  AiProviderReadinessProbeOptions,
  AiProviderReadinessSnapshot,
} from "../../types/ai-provider-readiness.types";

const READY_CODE = "AI_PROVIDER_PREFLIGHT_READY";
const DISABLED_CODE = "AI_PROVIDER_PREFLIGHT_DISABLED";
const TRANSPORT_CODE = "AI_PROVIDER_TRANSPORT_UNAVAILABLE";
const HTTP_CODE = "AI_PROVIDER_PREFLIGHT_HTTP_FAILED";
const AUTH_CODE = "AI_PROVIDER_AUTH_UNAVAILABLE";

@Injectable()
export class AiProviderReadinessService {
  private externalSnapshot: AiProviderReadinessSnapshot | null = null;
  private externalProbe: Promise<AiProviderReadinessSnapshot> | null = null;

  public constructor(
    private readonly config: AppConfigService,
    private readonly backpressure: AiProviderBackpressureService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async inspectForSelection(
    _selection: AiModelSelection,
    options: AiProviderReadinessProbeOptions,
  ): Promise<AiProviderReadinessSnapshot> {
    return this.inspectExternalProvider(options);
  }

  async assertReadyForSelection(
    selection: AiModelSelection,
    options: AiProviderReadinessProbeOptions,
  ): Promise<AiProviderReadinessSnapshot> {
    const snapshot = await this.inspectForSelection(selection, {
      ...options,
      force: options.force ?? true,
    });

    if (snapshot.ok) {
      return snapshot;
    }

    if (snapshot.retryable) {
      throw new TransientDependencyError(
        TRANSPORT_CODE,
        "AI provider is temporarily unavailable from the backend runtime; Sova will wait before starting model generation",
        this.snapshotMetadata(snapshot, true),
      );
    }

    throw new ExternalSourceError(
      snapshot.code ?? HTTP_CODE,
      snapshot.message,
      this.snapshotMetadata(snapshot, false),
    );
  }

  async inspectExternalProvider(
    options: AiProviderReadinessProbeOptions,
  ): Promise<AiProviderReadinessSnapshot> {
    if (!this.config.ai.providerReadiness.enabled) {
      const snapshot = this.disabledSnapshot("provider_readiness_disabled", DISABLED_CODE);
      this.externalSnapshot = snapshot;
      return snapshot;
    }

    const cached = this.cachedExternalSnapshot(options.force === true);
    if (cached) {
      return cached;
    }

    if (!this.externalProbe) {
      this.externalProbe = this.probeExternalProvider(options.reason).finally(() => {
        this.externalProbe = null;
      });
    }

    return this.externalProbe;
  }

  snapshot(): AiProviderReadinessSnapshot {
    return this.externalSnapshot ?? this.unknownSnapshot();
  }

  private cachedExternalSnapshot(force: boolean): AiProviderReadinessSnapshot | null {
    if (force || !this.externalSnapshot?.checkedAt) {
      return null;
    }

    const checkedAtMs = Date.parse(this.externalSnapshot.checkedAt);
    if (Number.isNaN(checkedAtMs)) {
      return null;
    }

    return Date.now() - checkedAtMs <= this.config.ai.providerReadiness.freshnessMs
      ? this.externalSnapshot
      : null;
  }

  private async probeExternalProvider(reason: string): Promise<AiProviderReadinessSnapshot> {
    const endpoint = this.resolveEndpoint();
    const startedAt = Date.now();

    try {
      const response = await fetch(endpoint, {
        method: "GET",
        signal: AbortSignal.timeout(this.config.ai.providerReadiness.timeoutMs),
        headers: {
          Authorization: this.authorizationHeader(),
          Accept: "application/json",
        },
      });
      const body = await response.text().catch(() => "");
      const snapshot = response.ok
        ? this.readySnapshot(endpoint, response.status)
        : this.httpFailureSnapshot(endpoint, response.status, body);

      this.externalSnapshot = snapshot;

      if (snapshot.ok) {
        this.backpressure.clearTransportBackpressure("external", {
          reason: "provider_readiness_probe_succeeded",
        });
        this.logger.info("AI provider readiness preflight completed", {
          operation: "ai_provider_readiness_preflight",
          providerScope: snapshot.providerScope,
          status: snapshot.status,
          statusCode: snapshot.statusCode,
          reason,
          durationMs: Date.now() - startedAt,
        });
        return snapshot;
      }

      this.logger.warn("AI provider readiness preflight failed", {
        operation: "ai_provider_readiness_preflight",
        providerScope: snapshot.providerScope,
        status: snapshot.status,
        statusCode: snapshot.statusCode,
        code: snapshot.code,
        message: snapshot.message,
        reason,
        durationMs: Date.now() - startedAt,
      });
      return snapshot;
    } catch (error) {
      const snapshot = this.transportFailureSnapshot(endpoint, error);
      this.externalSnapshot = snapshot;
      this.backpressure.recordProviderReadinessTransportFailure({
        model: "provider-preflight",
        providerScope: "external",
        details: {
          ...extractErrorDetails(error),
          providerReadinessReason: reason,
        },
      });
      this.logger.warn("AI provider readiness transport preflight failed", {
        operation: "ai_provider_readiness_preflight",
        providerScope: snapshot.providerScope,
        status: snapshot.status,
        code: snapshot.code,
        message: snapshot.message,
        reason,
        durationMs: Date.now() - startedAt,
      });
      return snapshot;
    }
  }

  private readySnapshot(endpoint: string, statusCode: number): AiProviderReadinessSnapshot {
    const now = new Date().toISOString();
    return {
      providerScope: "external",
      status: "ready",
      ok: true,
      retryable: false,
      checkedAt: now,
      nextCheckAt: null,
      endpoint,
      statusCode,
      code: READY_CODE,
      message: "AI provider is reachable from backend runtime",
      reason: null,
      blockedUntil: null,
    };
  }

  private httpFailureSnapshot(
    endpoint: string,
    statusCode: number,
    body: string,
  ): AiProviderReadinessSnapshot {
    const retryable = statusCode === 408 || statusCode === 425 || statusCode === 429 || statusCode >= 500;
    const authFailure = statusCode === 401 || statusCode === 403;
    const nowMs = Date.now();
    const nextCheckAt = retryable
      ? new Date(nowMs + this.config.ai.providerReadiness.retryDelayMs).toISOString()
      : null;

    return {
      providerScope: "external",
      status: retryable ? "waiting" : "blocked",
      ok: false,
      retryable,
      checkedAt: new Date(nowMs).toISOString(),
      nextCheckAt,
      endpoint,
      statusCode,
      code: authFailure ? AUTH_CODE : HTTP_CODE,
      message: authFailure
        ? "AI provider rejected the configured credentials or role"
        : `AI provider preflight returned HTTP ${statusCode}`,
      reason: safePreview(body, 500) || `HTTP ${statusCode}`,
      blockedUntil: nextCheckAt,
    };
  }

  private transportFailureSnapshot(
    endpoint: string,
    error: unknown,
  ): AiProviderReadinessSnapshot {
    const nowMs = Date.now();
    const nextCheckAt = new Date(
      nowMs + this.config.ai.providerReadiness.retryDelayMs,
    ).toISOString();
    const details = extractErrorDetails(error);
    const message = readDetail(details, "causeMessage") ?? readDetail(details, "errorMessage") ?? "AI provider transport failed";
    const code = readDetail(details, "causeCode") ?? readDetail(details, "code") ?? TRANSPORT_CODE;

    return {
      providerScope: "external",
      status: "waiting",
      ok: false,
      retryable: true,
      checkedAt: new Date(nowMs).toISOString(),
      nextCheckAt,
      endpoint,
      statusCode: 0,
      code: TRANSPORT_CODE,
      message: safePreview(message, 500),
      reason: safePreview([code, message].filter(Boolean).join(" | "), 500),
      blockedUntil: nextCheckAt,
    };
  }

  private unknownSnapshot(): AiProviderReadinessSnapshot {
    return {
      providerScope: "external",
      status: "unknown",
      ok: false,
      retryable: true,
      checkedAt: null,
      nextCheckAt: null,
      endpoint: this.resolveEndpoint(),
      statusCode: null,
      code: null,
      message: "AI provider readiness has not been checked yet",
      reason: null,
      blockedUntil: null,
    };
  }

  private disabledSnapshot(reason: string, code: string): AiProviderReadinessSnapshot {
    return {
      providerScope: "external",
      status: "disabled",
      ok: true,
      retryable: false,
      checkedAt: new Date().toISOString(),
      nextCheckAt: null,
      endpoint: this.resolveEndpoint(),
      statusCode: null,
      code,
      message: "AI provider readiness preflight is not required for this run",
      reason,
      blockedUntil: null,
    };
  }

  private snapshotMetadata(
    snapshot: AiProviderReadinessSnapshot,
    retryable: boolean,
  ): Readonly<Record<string, string | number | boolean | null>> {
    return {
      status: snapshot.statusCode,
      providerScope: snapshot.providerScope,
      providerReadinessStatus: snapshot.status,
      providerReadinessWait: retryable,
      providerReadinessEndpoint: snapshot.endpoint,
      providerReadinessNextCheckAt: snapshot.nextCheckAt,
      providerReadinessCheckedAt: snapshot.checkedAt,
      providerBackpressureKind: retryable ? "transport_unavailable" : null,
      providerBackpressureReason: snapshot.reason,
      providerBackpressureBlockedUntil: snapshot.blockedUntil,
      retryAfterMs: retryable ? this.retryAfterMs(snapshot) : null,
      analysisRetryAction: retryable ? "defer" : "fail",
      upstreamErrorCode: snapshot.code,
      upstreamErrorMessage: snapshot.message,
    };
  }

  private retryAfterMs(snapshot: AiProviderReadinessSnapshot): number {
    if (snapshot.nextCheckAt) {
      const nextCheckAtMs = Date.parse(snapshot.nextCheckAt);
      if (!Number.isNaN(nextCheckAtMs)) {
        return Math.max(1_000, nextCheckAtMs - Date.now());
      }
    }

    return this.config.ai.providerReadiness.retryDelayMs;
  }

  private resolveEndpoint(): string {
    const baseUrl = this.config.ai.baseUrl.replace(/\/+$/g, "");
    const path = this.config.ai.providerReadiness.endpointPath.startsWith("/")
      ? this.config.ai.providerReadiness.endpointPath
      : `/${this.config.ai.providerReadiness.endpointPath}`;
    return `${baseUrl}${path}`;
  }

  private authorizationHeader(): string {
    return `Bearer ${this.config.ai.token}`;
  }
}

function extractErrorDetails(
  error: unknown,
): Record<string, string | number | boolean | null> {
  const details: Record<string, string | number | boolean | null> = {};

  if (error instanceof Error) {
    details.errorName = error.name || "Error";
    details.errorMessage = safePreview(error.message, 500);
    Object.assign(details, extractCauseDetails(error.cause));
    return details;
  }

  if (typeof error === "string") {
    return { errorMessage: safePreview(error, 500) };
  }

  return { errorMessage: safePreview(String(error), 500) };
}

function extractCauseDetails(
  cause: unknown,
): Record<string, string | number | boolean | null> {
  if (!cause) return {};

  if (cause instanceof Error) {
    return {
      causeName: cause.name || "Error",
      causeMessage: safePreview(cause.message, 500),
      ...extractCauseFields(cause as unknown as Record<string, unknown>),
    };
  }

  return typeof cause === "object" && cause !== null
    ? extractCauseFields(cause as Record<string, unknown>)
    : { causeMessage: safePreview(String(cause), 500) };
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

function readDetail(
  details: Readonly<Record<string, string | number | boolean | null>>,
  key: string,
): string | null {
  const value = details[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function safePreview(value: string, limit: number): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length <= limit ? normalized : `${normalized.slice(0, limit - 1)}…`;
}
