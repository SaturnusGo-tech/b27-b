import { Injectable } from "@nestjs/common";

import { isAiProviderQuotaExhausted } from "../../../analysis/services/ai-provider-error-policy/ai-provider-error-policy";

import type { AiModelTarget } from "../../../analysis/types/ai-completions/ai-completions.types";
import type { AiCompletionFailure } from "../../../analysis/services/ai-chat-completion-failure/ai-chat-completion-failure.service";
import type {
  AnalysisProblemSeverity,
  AnalysisProblemDetails,
} from "../../types/analysis-problem.types";

@Injectable()
export class AnalysisProblemClassifierService {
  titleForRuntime(error: AiCompletionFailure): string {
    const status = this.status(error.metadata);
    const text = this.text(error.metadata);

    if (isAiProviderQuotaExhausted(error)) {
      return "AI provider исчерпал квоту или дневной cost limit";
    }
    if (error.code === "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID") {
      return "Недостаточно контекста для анализа";
    }
    if (error.code === "AI_PROVIDER_RATE_LIMITED" || status === 429) {
      return "Модель ограничила количество запросов";
    }
    if (status === 504 || error.code === "AI_COMPLETION_TIMEOUT") {
      return "Модель не ответила вовремя";
    }
    if (this.hasTransportFailureSignal(error.metadata)) {
      return "AI provider недоступен из backend runtime";
    }
    if (this.hasTokenLimitSignal(text)) return "Модель не приняла объём контекста";
    if (status && status >= 500) return "Модель временно недоступна";
    return "Сбой AI-модели во время анализа";
  }

  titleForHealth(status: number | null, text: string): string {
    if (status === 429 && /quota\s+exceeded|daily\s+cost\s+limit|monthly\s+cost\s+limit|cost\s+limit/i.test(text)) {
      return "AI provider исчерпал квоту или дневной cost limit";
    }
    if (status === 429) return "Модель отвечает rate limit";
    if (status === 504) return "Модель не проходит healthcheck по timeout";
    if (status && status >= 500) return "Модель не проходит healthcheck";
    if (this.hasTokenLimitSignal(text)) return "Модель отклоняет даже probe-запрос";
    return "Healthcheck модели завершился ошибкой";
  }

  titleForHealthError(details: unknown): string {
    if (this.hasTransportFailureSignal(details)) {
      return "AI provider недоступен из backend runtime";
    }

    return "Healthcheck модели не завершился";
  }

  severity(status: number | null, text: string): AnalysisProblemSeverity {
    if (status === 429 || status === 408 || status === 504 || status === null) {
      return "critical";
    }
    if (status && status >= 500) return "critical";
    if (this.hasTokenLimitSignal(text)) return "critical";
    return "warning";
  }

  runtimeDetails(
    target: AiModelTarget,
    error: AiCompletionFailure,
    input: Readonly<{ schemaName: string; prompt: string }>,
  ): AnalysisProblemDetails {
    return {
      schemaName: input.schemaName,
      promptChars: input.prompt.length,
      endpoint: target.endpoint,
      reasoningEffort: target.runtimePolicy.reasoningEffort ?? "unsupported",
      timeoutMs: target.runtimePolicy.requestTimeoutMs,
      ...(error.metadata ?? {}),
    };
  }

  status(details: unknown): number | null {
    if (!details || typeof details !== "object") return null;
    const value = (details as Record<string, unknown>).status;
    return typeof value === "number" ? value : null;
  }

  text(details: unknown): string {
    if (!details || typeof details !== "object") return "";
    return Object.values(details as Record<string, unknown>)
      .filter((value): value is string => typeof value === "string")
      .join("\n");
  }

  private hasTokenLimitSignal(value: string): boolean {
    return /token|context|too\s+large|maximum|exceed|контекст|токен/i.test(value);
  }

  private hasTransportFailureSignal(details: unknown): boolean {
    if (!details || typeof details !== "object") {
      return false;
    }

    const record = details as Record<string, unknown>;
    if (record.providerBackpressureKind === "transport_unavailable") {
      return true;
    }

    const causeCode = record.causeCode;
    return typeof causeCode === "string" &&
      [
        "EAI_AGAIN",
        "ECONNREFUSED",
        "ECONNRESET",
        "EHOSTUNREACH",
        "ENETUNREACH",
        "ENOTFOUND",
        "ETIMEDOUT",
        "UND_ERR_CONNECT_TIMEOUT",
      ].includes(causeCode);
  }
}
