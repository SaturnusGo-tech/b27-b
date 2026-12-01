import type {
  AiChatCompletionBody,
  AiModelTarget,
} from "../../../types/ai-completions/ai-completions.types";
import type { AiChatCompletionFailureService } from "../../ai-chat-completion-failure/ai-chat-completion-failure.service";

export async function readAiChatCompletionPayload(
  response: Response,
  target: AiModelTarget,
  failure: AiChatCompletionFailureService,
): Promise<AiChatCompletionBody> {
  const responseText = await response.text();
  const trimmed = responseText.trim();

  if (!trimmed) {
    throw failure.createInvalidResponseError(target);
  }

  const directPayload = tryParseBody(trimmed);
  if (directPayload) {
    return directPayload;
  }

  const ssePayload = tryParseSseBody(trimmed);
  if (ssePayload) {
    return ssePayload;
  }

  return { output_text: trimmed };
}

function tryParseBody(value: string): AiChatCompletionBody | null {
  const parsed = tryParseJson(value);
  return isChatCompletionBody(parsed) ? parsed : null;
}

function tryParseSseBody(value: string): AiChatCompletionBody | null {
  const dataLines = value
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line.length > 0 && line !== "[DONE]");

  for (let index = dataLines.length - 1; index >= 0; index -= 1) {
    const line = dataLines[index];
    if (line === undefined) {
      continue;
    }

    const parsed = tryParseJson(line);
    if (isChatCompletionBody(parsed)) {
      return parsed;
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  const joinedText = dataLines.join("\n").trim();
  return joinedText ? { output_text: joinedText } : null;
}

function tryParseJson(value: string): unknown | null {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function isChatCompletionBody(value: unknown): value is AiChatCompletionBody {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
