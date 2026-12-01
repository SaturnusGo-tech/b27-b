import { AI_PROMPT_ANONYMIZED_CONTEXT_TEXT } from "../../../constants/ai-prompt-anonymization/ai-prompt-anonymization.constants";
import type {
  AiOutboundAnonymizationAuditRecord,
  AiPromptAnonymizationMode,
  AiPromptAnonymizationResult,
} from "../../../types/ai-prompt-anonymization/ai-prompt-anonymization.types";

export function buildAiPromptAnonymizationAuditRecord(input: Readonly<{
  model: string;
  endpoint: string;
  schemaName: string;
  anonymization: AiPromptAnonymizationResult;
}>): AiOutboundAnonymizationAuditRecord {
  const redactions = input.anonymization.replacements.map((item) => ({
    replacement: item.replacement,
    reason: item.reason,
  }));
  const contextTextWithheld = input.anonymization.prompt.includes(
    AI_PROMPT_ANONYMIZED_CONTEXT_TEXT,
  );

  return {
    provider: "external",
    model: input.model,
    endpoint: input.endpoint,
    schemaName: input.schemaName,
    anonymizedAt: new Date().toISOString(),
    proofText: buildProofText(
      input.model,
      input.schemaName,
      redactions.length,
      contextTextWithheld,
      input.anonymization.mode,
    ),
    anonymizedPrompt: input.anonymization.prompt,
    redactions,
  };
}

function buildProofText(
  model: string,
  schemaName: string,
  redactionsCount: number,
  contextTextWithheld: boolean,
  mode: AiPromptAnonymizationMode,
): string {
  return [
    "Sova выполнила обезличивание полного outbound job container перед сетевым вызовом внешней AI-модели.",
    "Обезличивание применено к финальному prompt, в который уже входят root-задача, эпик, дочерние и связанные задачи, комментарии, документация, source/evidence, staff-login и весь собранный контекст анализа.",
    `Внешняя модель: ${model}.`,
    `Контракт результата: ${schemaName}.`,
    `Количество детерминированных замен идентификаторов: ${redactionsCount}.`,
    buildContextProofText(mode, contextTextWithheld),
    "Audit-блок содержит только обезличенный prompt и не содержит исходные Tracker/Wiki/персональные/секретные значения.",
  ].join("\n");
}

function buildContextProofText(
  mode: AiPromptAnonymizationMode,
  contextTextWithheld: boolean,
): string {
  if (mode === "preserve_context_semantics") {
    return "Смысловой текст источников был сохранён для external acceptance, но идентификаторы, ссылки, секреты, хосты и метаданные прошли deterministic redaction.";
  }

  return contextTextWithheld
    ? "Сырой текст источников из job container был скрыт и заменён безопасным NDA-placeholder до отправки наружу."
    : "Сырой текст источников не был найден в формате evidence text block; метаданные и свободный текст всё равно прошли redaction patterns.";
}
