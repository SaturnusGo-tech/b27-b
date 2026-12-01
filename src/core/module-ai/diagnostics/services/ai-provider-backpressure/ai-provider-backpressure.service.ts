import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { TransientDependencyError } from "../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import {
  classifyAiProviderBackpressure,
  isAiProviderQuotaExhausted,
  type AiProviderBackpressureKind,
} from "../../../analysis/services/ai-provider-error-policy/ai-provider-error-policy";
import type {
  AiModelProviderScope,
  AiModelTarget,
} from "../../../analysis/types/ai-completions/ai-completions.types";

export type { AiProviderBackpressureKind };

export type AiProviderBackpressureState = Readonly<{
  key: string;
  kind: AiProviderBackpressureKind;
  providerScope: AiModelProviderScope;
  model: string | null;
  statusCode: number;
  blockedUntilMs: number;
  blockedUntil: string;
  message: string;
  reason: string;
  firstSeenAt: string;
  lastSeenAt: string;
}>;

type BackpressureMetadata = Readonly<Record<string, string | number | boolean | null>>;

type HealthcheckHttpBackpressureInput = Readonly<{
  model: string;
  providerScope: AiModelProviderScope;
  statusCode: number;
  body: string;
  retryAfter: string | null;
}>;

type HealthcheckTransportBackpressureInput = Readonly<{
  model: string;
  providerScope: AiModelProviderScope;
  details: BackpressureMetadata;
}>;

@Injectable()
export class AiProviderBackpressureService {
  private readonly states = new Map<string, AiProviderBackpressureState>();

  public constructor(
    private readonly config: AppConfigService,
    private readonly logger: StructuredLoggerService,
  ) {}

  assertCanRequest(target: AiModelTarget): void {
    if (!this.config.ai.backpressure.enabled) return;

    const active = this.activeStateFor(target.provider, target.model);
    if (!active) return;

    const metadata: BackpressureMetadata = {
      status: active.statusCode,
      model: target.model,
      mode: target.provider,
      endpoint: target.endpoint,
      providerBackpressureKind: active.kind,
      providerBackpressureReason: active.reason,
      providerBackpressureBlockedUntil: active.blockedUntil,
      providerReadinessWait: active.kind === "transport_unavailable",
      analysisRetryAction: active.kind === "transport_unavailable" ? "defer" : null,
      retryAfterMs: Math.max(1_000, active.blockedUntilMs - Date.now()),
    };

    if (active.kind === "quota_exhausted") {
      throw new ExternalSourceError(
        "AI_PROVIDER_QUOTA_EXHAUSTED",
        "AI provider quota is exhausted; Sova stopped AI requests to prevent a retry storm",
        metadata,
      );
    }

    if (active.kind === "transport_unavailable") {
      throw new TransientDependencyError(
        "AI_PROVIDER_TRANSPORT_UNAVAILABLE",
        "AI provider transport is unavailable from backend runtime; Sova stopped AI requests to prevent a retry storm",
        metadata,
      );
    }

    throw new TransientDependencyError(
      "AI_PROVIDER_RATE_LIMITED",
      "AI provider is rate limited; Sova is applying model backpressure",
      metadata,
    );
  }

  activeStateFor(
    providerScope: AiModelProviderScope | "internal_coder",
    model: string,
  ): AiProviderBackpressureState | null {
    if (!this.config.ai.backpressure.enabled) return null;
    if (providerScope === "internal_coder") return null;

    this.evictExpired();

    return (
      this.states.get(this.providerScopeKey(providerScope)) ??
      this.states.get(this.modelKey(providerScope, model)) ??
      null
    );
  }

  recordRuntimeFailure(target: AiModelTarget, error: unknown): AiProviderBackpressureState | null {
    if (!this.config.ai.backpressure.enabled) return null;

    const kind = classifyAiProviderBackpressure(error);
    if (!kind) return null;

    const metadata = readMetadata(error);
    const statusCode = readStatusCode(metadata) ?? this.statusCodeFor(kind);
    const retryAfter = readString(metadata, "retryAfter") ??
      readString(metadata, "upstreamRetryAfter");

    return this.record({
      kind,
      providerScope: target.provider === "internal_coder" ? "internal" : target.provider,
      model: this.backpressureModel(kind, target.model),
      statusCode,
      retryAfter,
      reason: this.reasonFromMetadata(metadata, kind),
      message: this.messageFor(kind, "runtime"),
    });
  }

  recordHealthcheckHttpFailure(
    input: HealthcheckHttpBackpressureInput,
  ): AiProviderBackpressureState | null {
    if (!this.config.ai.backpressure.enabled) return null;

    const metadata = {
      status: input.statusCode,
      upstreamBodyPreview: input.body,
      upstreamRetryAfter: input.retryAfter,
    } as const;
    const kind = classifyAiProviderBackpressure({ metadata });
    if (!kind) return null;

    return this.record({
      kind,
      providerScope: input.providerScope,
      model: this.backpressureModel(kind, input.model),
      statusCode: input.statusCode,
      retryAfter: input.retryAfter,
      reason: this.reasonFromMetadata(metadata, kind),
      message: this.messageFor(kind, "healthcheck"),
    });
  }

  recordHealthcheckTransportFailure(
    _input: HealthcheckTransportBackpressureInput,
  ): AiProviderBackpressureState | null {
    return null;
  }

  recordProviderReadinessTransportFailure(
    input: HealthcheckTransportBackpressureInput,
  ): AiProviderBackpressureState | null {
    if (!this.config.ai.backpressure.enabled) return null;

    const metadata: BackpressureMetadata = {
      ...input.details,
      providerBackpressureKind: "transport_unavailable",
    };

    return this.record({
      kind: "transport_unavailable",
      providerScope: input.providerScope,
      model: this.backpressureModel("transport_unavailable", input.model),
      statusCode: this.statusCodeFor("transport_unavailable"),
      retryAfter: null,
      reason: this.reasonFromMetadata(metadata, "transport_unavailable"),
      message: this.messageFor("transport_unavailable", "readiness"),
    });
  }

  clearTransportBackpressure(
    providerScope: AiModelProviderScope,
    metadata: Readonly<{ reason: string }>,
  ): void {
    if (!this.config.ai.backpressure.enabled) return;

    this.evictExpired();

    const key = this.providerScopeKey(providerScope);
    const state = this.states.get(key);
    if (state?.kind !== "transport_unavailable") return;

    this.states.delete(key);
    this.logger.info("AI provider transport backpressure cleared", {
      operation: "ai_provider_backpressure",
      kind: state.kind,
      providerScope: state.providerScope,
      blockedUntil: state.blockedUntil,
      reason: metadata.reason,
    });
  }

  isQuotaExhausted(error: unknown): boolean {
    return isAiProviderQuotaExhausted(error);
  }

  private record(
    input: Readonly<{
      kind: AiProviderBackpressureKind;
      providerScope: AiModelProviderScope;
      model: string | null;
      statusCode: number;
      retryAfter: string | null;
      reason: string;
      message: string;
    }>,
  ): AiProviderBackpressureState {
    const key = input.model
      ? this.modelKey(input.providerScope, input.model)
      : this.providerScopeKey(input.providerScope);
    const nowMs = Date.now();
    const current = this.states.get(key);
    const cooldownMs = this.cooldownMs(input.kind, input.retryAfter);
    const blockedUntilMs = Math.max(current?.blockedUntilMs ?? 0, nowMs + cooldownMs);
    const now = new Date(nowMs).toISOString();
    const state: AiProviderBackpressureState = {
      key,
      kind: input.kind,
      providerScope: input.providerScope,
      model: input.model,
      statusCode: input.statusCode,
      blockedUntilMs,
      blockedUntil: new Date(blockedUntilMs).toISOString(),
      message: input.message,
      reason: input.reason,
      firstSeenAt: current?.firstSeenAt ?? now,
      lastSeenAt: now,
    };

    this.states.set(key, state);

    if (!current || current.blockedUntilMs < blockedUntilMs) {
      this.logger.warn("AI provider backpressure activated", {
        operation: "ai_provider_backpressure",
        kind: state.kind,
        providerScope: state.providerScope,
        model: state.model,
        statusCode: state.statusCode,
        blockedUntil: state.blockedUntil,
        reason: state.reason,
      });
    }

    return state;
  }

  private backpressureModel(kind: AiProviderBackpressureKind, model: string): string | null {
    return kind === "transport_unavailable" ? null : model;
  }

  private cooldownMs(kind: AiProviderBackpressureKind, retryAfter: string | null): number {
    const retryAfterMs = parseRetryAfterMs(retryAfter);
    if (retryAfterMs !== null) {
      return retryAfterMs;
    }

    if (kind === "quota_exhausted") {
      return this.config.ai.backpressure.quotaExhaustedCooldownMs;
    }

    if (kind === "transport_unavailable") {
      return this.config.ai.backpressure.transportFailureCooldownMs;
    }

    return this.config.ai.backpressure.rateLimitCooldownMs;
  }

  private reasonFromMetadata(
    metadata: BackpressureMetadata | null,
    kind: AiProviderBackpressureKind,
  ): string {
    const upstream = metadata
      ? [
          readString(metadata, "upstreamErrorCode"),
          readString(metadata, "upstreamErrorMessage"),
          readString(metadata, "upstreamBodyPreview"),
          readString(metadata, "causeCode"),
          readString(metadata, "causeMessage"),
          readString(metadata, "errorMessage"),
          readString(metadata, "providerBackpressureReason"),
        ].filter(Boolean).join(" | ")
      : "";

    if (upstream) {
      return safePreview(upstream, 500);
    }

    return kind;
  }

  private statusCodeFor(kind: AiProviderBackpressureKind): number {
    return kind === "transport_unavailable" ? 0 : 429;
  }

  private messageFor(
    kind: AiProviderBackpressureKind,
    source: "healthcheck" | "readiness" | "runtime",
  ): string {
    if (kind === "quota_exhausted") return "AI provider quota/cost limit is exhausted";
    if (kind === "transport_unavailable") {
      if (source === "healthcheck") {
        return "AI provider transport healthcheck failed";
      }
      if (source === "readiness") {
        return "AI provider transport is unavailable in readiness preflight";
      }
      return "AI provider transport is unavailable from backend runtime";
    }
    return source === "healthcheck"
      ? "AI provider rate limited healthcheck requests"
      : "AI provider rate limited the model";
  }

  private evictExpired(): void {
    const now = Date.now();
    for (const [key, state] of this.states.entries()) {
      if (state.blockedUntilMs <= now) {
        this.states.delete(key);
      }
    }
  }

  private providerScopeKey(providerScope: AiModelProviderScope): string {
    return `provider-scope:${providerScope}`;
  }

  private modelKey(providerScope: AiModelProviderScope, model: string): string {
    return `model:${providerScope}:${model}`;
  }
}

function readMetadata(error: unknown): BackpressureMetadata | null {
  if (!error || typeof error !== "object") return null;
  const metadata = (error as { metadata?: unknown }).metadata;
  return metadata && typeof metadata === "object"
    ? metadata as BackpressureMetadata
    : null;
}

function readStatusCode(metadata: BackpressureMetadata | null): number | null {
  const status = metadata?.status;
  return typeof status === "number" ? status : null;
}

function readString(
  metadata: BackpressureMetadata | null,
  key: string,
): string | null {
  const value = metadata?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.max(1_000, Math.floor(seconds * 1_000));
  }

  const timestamp = Date.parse(value);
  if (!Number.isNaN(timestamp)) {
    return Math.max(1_000, timestamp - Date.now());
  }

  return null;
}

function safePreview(value: string, limit: number): string {
  return value.length <= limit ? value : `${value.slice(0, limit - 3)}...`;
}
