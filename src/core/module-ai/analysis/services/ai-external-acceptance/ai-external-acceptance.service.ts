import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type {
  AiStructuredOutputRequest,
  AiStructuredOutputResult,
} from "../../types/ai-completions/ai-completions.types";
import { EXTERNAL_ACCEPTANCE_QUALITY_GUARDRAILS } from "../../prompt/analysis-quality-guardrails/analysis-quality-guardrails.prompt";
import { AiChatCompletionsClient } from "../ai-chat-completions/ai-chat-completions.client";
import { AiCompletionTargetResolverService } from "../ai-completion-target-resolver/ai-completion-target-resolver.service";
import { isExternalModelAccessDenied } from "../ai-provider-error-policy/ai-provider-error-policy";

@Injectable()
export class AiExternalAcceptanceService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly client: AiChatCompletionsClient,
    private readonly targetResolver: AiCompletionTargetResolverService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async accept(
    input: AiStructuredOutputRequest,
  ): Promise<AiStructuredOutputResult | null> {
    if (this.shouldSkipOversizedPrompt(input)) {
      this.logger.warn("External AI acceptance skipped because prompt is oversized", {
        schemaName: input.schemaName,
        promptChars: input.prompt.length,
        maxPromptChars: this.config.ai.externalAcceptanceMaxPromptChars,
      });

      return null;
    }

    const target = this.targetResolver.resolveExternalAcceptanceTarget(
      input.modelSelection,
    );

    if (!target) {
      return null;
    }

    try {
      return await this.client.createStructuredObjectWithTarget(
        {
          ...input,
          prompt: this.buildAcceptancePrompt(input.prompt, input.schemaName),
        },
        target,
      );
    } catch (error) {
      if (isExternalModelAccessDenied(error, target)) {
        this.logger.warn("External AI acceptance skipped because robot has no external model access", {
          model: target.model,
          role: target.role,
          schemaName: input.schemaName,
          code: "AI_EXTERNAL_ACCEPTANCE_ACCESS_DENIED",
        });

        return null;
      }

      if (this.config.ai.externalAcceptanceRequired) {
        throw error;
      }

      this.logger.warn("External AI acceptance failed", {
        model: target.model,
        role: target.role,
        schemaName: input.schemaName,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });

      return null;
    }
  }

  private shouldSkipOversizedPrompt(input: AiStructuredOutputRequest): boolean {
    return (
      this.config.ai.externalAcceptanceSkipOversizedPrompt &&
      input.prompt.length > this.config.ai.externalAcceptanceMaxPromptChars
    );
  }

  private buildAcceptancePrompt(prompt: string, schemaName: string): string {
    return [
      "Ты — независимая external acceptance модель для Sova QA.",
      "Работай только с обезличенным контекстом, который будет передан ниже.",
      "Твоя задача — провести второй строгий разбор и вернуть только подтверждённые источниками улучшения результата.",
      ...EXTERNAL_ACCEPTANCE_QUALITY_GUARDRAILS,
      "Не оценивай качество первой модели, не пиши комментарии вне JSON.",
      "Верни полноценный artifact по тому же JSON-контракту.",
      `Контракт результата: ${schemaName}.`,
      "Не используй реальные идентификаторы, которых нет в обезличенном контексте.",
      "Не добавляй выводы без evidence/source привязки из переданного контекста.",
      "",
      "ANONYMIZED_PRIMARY_PROMPT:",
      prompt,
    ].join("\n");
  }
}
