import { Injectable } from "@nestjs/common";

import { TransientDependencyError } from "../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import type {
  AiModelTarget,
  AiStructuredOutputRequest,
  AiStructuredOutputResult,
} from "../../types/ai-completions/ai-completions.types";
import { AiChatCompletionAttemptService } from "../ai-chat-completion-attempt/ai-chat-completion-attempt.service";
import { AiCompletionTargetResolverService } from "../ai-completion-target-resolver/ai-completion-target-resolver.service";
import {
  isAiProviderTransportUnavailable,
  isExternalModelAccessDenied,
  shouldStopAiFallback,
} from "../ai-provider-error-policy/ai-provider-error-policy";

@Injectable()
export class AiChatCompletionsClient {
  public constructor(
    private readonly targetResolver: AiCompletionTargetResolverService,
    private readonly attemptService: AiChatCompletionAttemptService,
  ) {}

  async createStructuredObject(
    input: AiStructuredOutputRequest,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const result = await this.createStructuredObjectWithAudit(input, signal);
    return result.output;
  }

  async createStructuredObjectWithTarget(
    input: AiStructuredOutputRequest,
    target: AiModelTarget,
    signal?: AbortSignal,
  ): Promise<AiStructuredOutputResult> {
    return this.attemptService.execute(input, target, 1, 1, signal);
  }

  async createStructuredObjectWithAudit(
    input: AiStructuredOutputRequest,
    signal?: AbortSignal,
  ): Promise<AiStructuredOutputResult> {
    const targets = this.targetResolver.resolveCandidates(
      input.schemaName,
      input.modelSelection,
    );
    let lastError: unknown = null;
    let externalAccessDenied = false;

    for (const [index, target] of targets.entries()) {
      this.throwIfAborted(signal);

      if (externalAccessDenied && target.provider === "external") {
        continue;
      }

      try {
        return await this.attemptService.execute(
          input,
          target,
          index + 1,
          targets.length,
          signal,
        );
      } catch (error) {
        if (signal?.aborted) {
          throw error;
        }
        lastError = error;
        if (shouldStopAiFallback(error)) {
          throw error;
        }
        if (isExternalModelAccessDenied(error, target)) {
          externalAccessDenied = true;
        }
      }
    }

    if (lastError) {
      throw lastError;
    }

    throw new TransientDependencyError(
      "AI_COMPLETION_TARGETS_EMPTY",
      "AI execution did not resolve any model target",
    );
  }

  private throwIfAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) return;

    throw new TransientDependencyError(
      "AI_COMPLETION_CANCELLED",
      "AI execution was cancelled by caller",
      { reason: String(signal.reason ?? "aborted") },
    );
  }
}
