import type {
  AiPromptAnonymizationReplacement,
} from "../../../types/ai-prompt-anonymization/ai-prompt-anonymization.types";

export function restoreAiPromptAnonymizedValue<T>(
  value: T,
  replacements: readonly AiPromptAnonymizationReplacement[],
): T {
  if (replacements.length === 0) {
    return value;
  }

  return restoreValue(value, replacements) as T;
}

function restoreValue(
  value: unknown,
  replacements: readonly AiPromptAnonymizationReplacement[],
): unknown {
  if (typeof value === "string") {
    return restoreString(value, replacements);
  }

  if (Array.isArray(value)) {
    return value.map((item) => restoreValue(item, replacements));
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        restoreString(key, replacements),
        restoreValue(entry, replacements),
      ]),
    );
  }

  return value;
}

function restoreString(
  value: string,
  replacements: readonly AiPromptAnonymizationReplacement[],
): string {
  return replacements.reduce(
    (current, item) => current.split(item.replacement).join(item.original),
    value,
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
