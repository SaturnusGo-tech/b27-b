import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppError } from "../../../../../shared/errors/exceptions/app-error/app-error";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import {
  ANALYSIS_EXECUTION_ERROR_CODE,
  ANALYSIS_JOB_RETRY_MAX_DELAY_MS,
  ANALYSIS_RETRYABLE_EXTERNAL_ERROR_CODES,
} from "../../constants/analysis-job/analysis-job.constants";
import type {
  AnalysisExecutionJobFailure,
  AnalysisExecutionJobRecord,
} from "../../types/analysis-job/model/analysis-job.types";
import type { AnalysisRetryDecision } from "../../types/analysis-job/retry/analysis-job-retry.types";

@Injectable()
export class AnalysisJobRetryPolicyService {
  public constructor(private readonly config: AppConfigService) {}

  decide(
    job: AnalysisExecutionJobRecord,
    error: unknown,
  ): AnalysisRetryDecision {
    return this.decideFailure(job, this.toFailure(error));
  }

  decideFailure(
    job: AnalysisExecutionJobRecord,
    failure: AnalysisExecutionJobFailure,
  ): AnalysisRetryDecision {
    if (this.isProviderReadinessWaitFailure(failure)) {
      if (this.providerReadinessWaitTimedOut(job)) {
        return {
          action: "fail",
          failure: this.providerReadinessTimeoutFailure(job, failure),
        };
      }

      const delayMs = this.delayForProviderReadiness(failure);
      return {
        action: "defer",
        failure,
        delayMs,
        runAfter: new Date(Date.now() + delayMs).toISOString(),
        attemptsPreserved: true,
      };
    }

    const maxAttempts = this.maxAttemptsForFailure(job, failure);
    if (!failure.retryable || job.attempts >= maxAttempts) {
      return {
        action: "fail",
        failure,
      };
    }

    const delayMs = this.delayForFailure(job, failure);

    return {
      action: "retry",
      failure,
      delayMs,
      runAfter: new Date(Date.now() + delayMs).toISOString(),
    };
  }

  toFailure(error: unknown): AnalysisExecutionJobFailure {
    if (error instanceof AppError) {
      return {
        code: error.code,
        message: error.safeMessage,
        retryable: this.isRetryableAtJobLevel(error),
        category: error.category,
        httpStatus: this.externalStatus(error),
        ...(error.metadata ? { metadata: error.metadata } : {}),
      };
    }

    return {
      code: ANALYSIS_EXECUTION_ERROR_CODE.pipelineFailed,
      message: "Analysis pipeline failed before a consistent result could be produced",
      retryable: false,
    };
  }

  staleLeaseFailure(): AnalysisExecutionJobFailure {
    return {
      code: ANALYSIS_EXECUTION_ERROR_CODE.jobLeaseExpired,
      message: "Analysis worker lease expired before the job reached a terminal state",
      retryable: true,
    };
  }

  private externalStatus(error: AppError): number | null {
    const status = Number(error.metadata?.status);
    return Number.isInteger(status) ? status : null;
  }

  private isRetryableAtJobLevel(error: AppError): boolean {
    if (error.code.startsWith("DOCUMENT_")) {
      return false;
    }

    if (
      error.code === "AI_PROVIDER_QUOTA_EXHAUSTED" ||
      error.metadata?.providerBackpressureKind === "quota_exhausted"
    ) {
      return this.isResumableLargeEpicQuotaFailure({
        code: error.code,
        message: error.safeMessage,
        retryable: false,
        category: error.category,
        httpStatus: this.externalStatus(error),
        ...(error.metadata ? { metadata: error.metadata } : {}),
      });
    }

    return error.retryable || this.isRetryableExternal(error);
  }

  private isRetryableExternal(error: AppError): boolean {
    if (!(error instanceof ExternalSourceError)) {
      return false;
    }

    if (
      error.code === "AI_PROVIDER_QUOTA_EXHAUSTED" ||
      error.metadata?.providerBackpressureKind === "quota_exhausted"
    ) {
      return this.isResumableLargeEpicQuotaFailure({
        code: error.code,
        message: error.safeMessage,
        retryable: false,
        category: error.category,
        httpStatus: this.externalStatus(error),
        ...(error.metadata ? { metadata: error.metadata } : {}),
      });
    }

    if (error.code.includes("TIMEOUT")) {
      return true;
    }

    const status = Number(error.metadata?.status);
    if (Number.isInteger(status)) {
      return status === 408 || status === 425 || status === 429 || status >= 500;
    }

    return ANALYSIS_RETRYABLE_EXTERNAL_ERROR_CODES.includes(
      error.code as (typeof ANALYSIS_RETRYABLE_EXTERNAL_ERROR_CODES)[number],
    );
  }


  private isProviderReadinessWaitFailure(
    failure: AnalysisExecutionJobFailure,
  ): boolean {
    return (
      failure.code === "AI_PROVIDER_TRANSPORT_UNAVAILABLE" ||
      failure.metadata?.providerReadinessWait === true ||
      failure.metadata?.analysisRetryAction === "defer" ||
      failure.metadata?.providerBackpressureKind === "transport_unavailable"
    );
  }

  private providerReadinessWaitTimedOut(
    job: AnalysisExecutionJobRecord,
  ): boolean {
    const createdAtMs = Date.parse(job.createdAt);
    if (Number.isNaN(createdAtMs)) {
      return false;
    }

    return Date.now() - createdAtMs >= this.config.ai.providerReadiness.maxWaitMs;
  }

  private providerReadinessTimeoutFailure(
    job: AnalysisExecutionJobRecord,
    failure: AnalysisExecutionJobFailure,
  ): AnalysisExecutionJobFailure {
    return {
      ...failure,
      retryable: false,
      message:
        "AI provider remained unavailable for the configured readiness wait window",
      metadata: {
        ...(failure.metadata ?? {}),
        providerReadinessWaitTimedOut: true,
        providerReadinessMaxWaitMs: this.config.ai.providerReadiness.maxWaitMs,
        jobCreatedAt: job.createdAt,
      },
    };
  }

  private delayForProviderReadiness(
    failure: AnalysisExecutionJobFailure,
  ): number {
    const retryAfterMs = readPositiveNumber(failure.metadata?.retryAfterMs);
    if (retryAfterMs !== null) {
      return this.clampProviderReadinessDelay(retryAfterMs);
    }

    const nextCheckDelayMs = this.delayUntil(
      readString(failure.metadata?.providerReadinessNextCheckAt) ??
        readString(failure.metadata?.providerBackpressureBlockedUntil),
    );
    if (nextCheckDelayMs !== null) {
      return this.clampProviderReadinessDelay(nextCheckDelayMs);
    }

    return this.clampProviderReadinessDelay(
      this.config.ai.providerReadiness.retryDelayMs,
    );
  }

  private clampProviderReadinessDelay(delayMs: number): number {
    return Math.min(
      this.config.ai.providerReadiness.waitMaxDelayMs,
      Math.max(1_000, Math.floor(delayMs)),
    );
  }

  private delayUntil(value: string | null): number | null {
    if (!value) return null;
    const timestamp = Date.parse(value);
    if (Number.isNaN(timestamp)) return null;
    return Math.max(1_000, timestamp - Date.now());
  }

  private delayForFailure(
    job: AnalysisExecutionJobRecord,
    failure: AnalysisExecutionJobFailure,
  ): number {
    if (this.isResumableLargeEpicQuotaFailure(failure)) {
      return Math.max(
        1_000,
        this.config.ai.backpressure.quotaExhaustedCooldownMs,
      );
    }

    return Math.min(
      this.config.analysisExecution.retryBaseDelayMs *
        2 ** Math.max(job.attempts - 1, 0),
      ANALYSIS_JOB_RETRY_MAX_DELAY_MS,
    );
  }

  private maxAttemptsForFailure(
    job: AnalysisExecutionJobRecord,
    failure: AnalysisExecutionJobFailure,
  ): number {
    if (!this.isResumableLargeEpicQuotaFailure(failure)) {
      return job.maxAttempts;
    }

    return Math.max(job.maxAttempts, this.config.ai.largeEpic.quotaResumeMaxAttempts);
  }

  private isResumableLargeEpicQuotaFailure(
    failure: AnalysisExecutionJobFailure,
  ): boolean {
    return (
      this.config.ai.largeEpic.enabled &&
      this.config.ai.largeEpic.resumeFailedChunks &&
      failure.code === "AI_PROVIDER_QUOTA_EXHAUSTED" &&
      failure.metadata?.providerBackpressureKind === "quota_exhausted" &&
      failure.metadata?.largeEpicResumable === true
    );
  }
}


function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readPositiveNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}
