import { Injectable } from "@nestjs/common";

import { AiOutputError } from "../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { TransientDependencyError } from "../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import type { AiModelTarget } from "../../types/ai-completions/ai-completions.types";
import { isAiProviderQuotaExhausted } from "../ai-provider-error-policy/ai-provider-error-policy";

type AiCompletionFailureMetadata = Readonly<
  Record<string, string | number | boolean | null>
>;

export type AiCompletionFailure =
  | ExternalSourceError
  | TransientDependencyError
  | AiOutputError;

@Injectable()
export class AiChatCompletionFailureService {
  createHttpError(
    status: number,
    target: AiModelTarget,
    upstreamMetadata: AiCompletionFailureMetadata = {},
  ): ExternalSourceError | TransientDependencyError {
    const metadata = {
      status,
      model: target.model,
      mode: target.provider,
      endpoint: target.endpoint,
      reasoningEffort: target.runtimePolicy.reasoningEffort ?? "unsupported",
      ...upstreamMetadata,
    };

    if (isAiProviderQuotaExhausted(metadata)) {
      return new ExternalSourceError(
        "AI_PROVIDER_QUOTA_EXHAUSTED",
        "AI provider quota is exhausted; Sova stopped AI requests to prevent a retry storm",
        {
          ...metadata,
          providerBackpressureKind: "quota_exhausted",
        },
      );
    }

    if (status === 429) {
      return new TransientDependencyError(
        "AI_PROVIDER_RATE_LIMITED",
        "AI provider is rate limited; Sova is applying model backpressure",
        {
          ...metadata,
          providerBackpressureKind: "rate_limited",
        },
      );
    }

    if (this.isRetryableStatus(status)) {
      return new TransientDependencyError(
        "AI_COMPLETION_REJECTED",
        "AI provider rejected the analysis request",
        metadata,
      );
    }

    return new ExternalSourceError(
      "AI_COMPLETION_REJECTED",
      "AI provider rejected the analysis request",
      metadata,
    );
  }


  createInvalidResponseError(target: AiModelTarget): TransientDependencyError {
    return new TransientDependencyError(
      "AI_COMPLETION_FAILED",
      "AI provider did not return a usable response",
      {
        model: target.model,
        mode: target.provider,
        reasoningEffort: target.runtimePolicy.reasoningEffort ?? "unsupported",
      },
    );
  }

  normalize(error: unknown): AiCompletionFailure {
    if (
      error instanceof ExternalSourceError ||
      error instanceof TransientDependencyError ||
      error instanceof AiOutputError
    ) {
      return error;
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      return new TransientDependencyError(
        "AI_COMPLETION_TIMEOUT",
        "AI provider did not return a usable response",
        errorDetails(error),
      );
    }

    return new TransientDependencyError(
      "AI_COMPLETION_FAILED",
      "AI provider did not return a usable response",
      errorDetails(error),
    );
  }

  private isRetryableStatus(status: number): boolean {
    return status === 408 || status === 425 || status === 429 || status >= 500;
  }
}

function errorDetails(error: unknown): AiCompletionFailureMetadata {
  const details: Record<string, string | number | boolean | null> = {};

  if (error instanceof Error) {
    details.errorName = error.name || "Error";
    details.errorMessage = safePreview(error.message);
    Object.assign(
      details,
      errorTransportFields(error as unknown as Record<string, unknown>),
      causeDetails(error.cause),
    );
    return details;
  }

  if (typeof error === "string") {
    return { errorMessage: safePreview(error) };
  }

  return { errorMessage: safePreview(String(error)) };
}


function errorTransportFields(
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
      details[`error${capitalize(key)}`] = field;
    }
  }

  return details;
}

function causeDetails(
  cause: unknown,
): Record<string, string | number | boolean | null> {
  if (!cause) {
    return {};
  }

  if (cause instanceof Error) {
    return {
      causeName: cause.name || "Error",
      causeMessage: safePreview(cause.message),
      ...recordCauseFields(cause as unknown as Record<string, unknown>),
    };
  }

  if (typeof cause === "object") {
    return recordCauseFields(cause as Record<string, unknown>);
  }

  return { causeMessage: safePreview(String(cause)) };
}

function recordCauseFields(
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

function safePreview(value: string): string {
  const redacted = value
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/OAuth\s+[A-Za-z0-9._~+/=-]+/gi, "OAuth [redacted]")
    .replace(
      /(["']?(?:authorization|api[_-]?key|token|secret)["']?\s*[:=]\s*["'])([^"']+)(["'])/gi,
      "$1[redacted]$3",
    );

  return redacted.length > 500 ? `${redacted.slice(0, 500)}...` : redacted;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
