import { Injectable } from "@nestjs/common";

import {
  AI_PROMPT_ANONYMIZATION_FREE_TEXT_PATTERNS,
  AI_PROMPT_ANONYMIZATION_METADATA_LINE_PATTERNS,
  AI_PROMPT_ANONYMIZATION_STRUCTURED_VALUE_PATTERNS,
  AI_PROMPT_ANONYMIZED_CONTEXT_TEXT,
  AI_PROMPT_ANONYMIZED_METADATA_VALUE,
} from "../../constants/ai-prompt-anonymization/ai-prompt-anonymization.constants";
import type {
  AiOutboundAnonymizationAuditRecord,
  AiPromptAnonymizationMode,
  AiPromptAnonymizationReason,
  AiPromptAnonymizationReplacement,
  AiPromptAnonymizationResult,
} from "../../types/ai-prompt-anonymization/ai-prompt-anonymization.types";
import { buildAiPromptAnonymizationAuditRecord } from "./audit/ai-prompt-anonymization-audit.builder";
import { restoreAiPromptAnonymizedValue } from "./restore/ai-prompt-anonymization.restorer";

@Injectable()
export class AiOutboundPromptAnonymizerService {
  // Final server-side sanitizer for external AI calls. It is invoked from
  // AiChatCompletionAttemptService after the full analysis prompt is assembled
  // and before requestBuilder/fetch can serialize anything for the provider.
  // Raw-to-placeholder mapping stays in this process memory and is never
  // copied into logs or audit records.
  public anonymize(
    prompt: string,
    mode: AiPromptAnonymizationMode = "withhold_context_text",
  ): AiPromptAnonymizationResult {
    const replacements: AiPromptAnonymizationReplacement[] = [];
    let safePrompt = prompt;

    safePrompt = this.replaceStructuredValues(safePrompt, replacements);
    safePrompt = this.replaceMetadataLines(safePrompt);
    safePrompt = this.replaceEvidenceTextByMode(safePrompt, mode);
    safePrompt = this.replaceFreeTextValues(safePrompt, replacements);

    return { prompt: safePrompt, replacements, mode };
  }

  public createAuditRecord(input: Readonly<{
    model: string;
    endpoint: string;
    schemaName: string;
    anonymization: AiPromptAnonymizationResult;
  }>): AiOutboundAnonymizationAuditRecord {
    return buildAiPromptAnonymizationAuditRecord(input);
  }

  public restore<T>(
    value: T,
    replacements: readonly AiPromptAnonymizationReplacement[],
  ): T {
    return restoreAiPromptAnonymizedValue(value, replacements);
  }

  private replaceStructuredValues(
    input: string,
    replacements: AiPromptAnonymizationReplacement[],
  ): string {
    return AI_PROMPT_ANONYMIZATION_STRUCTURED_VALUE_PATTERNS.reduce(
      (current, pattern) =>
        current.replace(pattern.regex, (_match, prefix: string, raw: string) => {
          const value = raw.trim();
          const replacement = this.replacementFor(
            value,
            pattern.prefix,
            pattern.reason,
            replacements,
          );

          return `${prefix}${replacement}`;
        }),
      input,
    );
  }

  private replaceMetadataLines(input: string): string {
    return AI_PROMPT_ANONYMIZATION_METADATA_LINE_PATTERNS.reduce(
      (current, pattern) =>
        current.replace(pattern, (_match, prefix: string) =>
          `${prefix}${AI_PROMPT_ANONYMIZED_METADATA_VALUE}`,
        ),
      input,
    );
  }

  private replaceEvidenceTextByMode(
    input: string,
    mode: AiPromptAnonymizationMode,
  ): string {
    if (mode === "preserve_context_semantics") {
      return input;
    }

    return input.replace(
      /(\ntext:\n)([\s\S]*?)(?=\n\n\[|$)/g,
      (_match, prefix: string) => `${prefix}${AI_PROMPT_ANONYMIZED_CONTEXT_TEXT}`,
    );
  }

  private replaceFreeTextValues(
    input: string,
    replacements: AiPromptAnonymizationReplacement[],
  ): string {
    return AI_PROMPT_ANONYMIZATION_FREE_TEXT_PATTERNS.reduce(
      (current, pattern) =>
        current.replace(pattern.regex, (match: string) =>
          this.replacementFor(match, pattern.prefix, pattern.reason, replacements),
        ),
      input,
    );
  }

  private replacementFor(
    original: string,
    prefix: string,
    reason: AiPromptAnonymizationReason,
    replacements: AiPromptAnonymizationReplacement[],
  ): string {
    const existing = replacements.find((item) => item.original === original);

    if (existing) {
      return existing.replacement;
    }

    const prefixCount = replacements.filter((item) =>
      item.replacement.startsWith(`[${prefix}_`),
    ).length;
    const replacement = `[${prefix}_${prefixCount + 1}]`;
    replacements.push({ original, replacement, reason });
    return replacement;
  }

}
