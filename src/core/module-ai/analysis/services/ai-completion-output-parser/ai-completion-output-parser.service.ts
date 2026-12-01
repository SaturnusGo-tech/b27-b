import { Injectable } from "@nestjs/common";

import { AiOutputError } from "../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import type {
  AiChatCompletionBody,
  AiChatCompletionContentBlock,
  AiResponseOutputContent,
} from "../../types/ai-completions/ai-completions.types";

@Injectable()
export class AiCompletionOutputParserService {
  parse(payload: AiChatCompletionBody): unknown {
    const normalizedPayload = this.unwrapProviderEnvelope(payload);
    const parsed = this.extractParsedObject(normalizedPayload);
    if (parsed !== null) {
      return parsed;
    }

    return this.parseJson(this.extractOutputText(normalizedPayload));
  }

  private unwrapProviderEnvelope(payload: AiChatCompletionBody): AiChatCompletionBody {
    if (this.isStructuredObject(payload.response)) {
      return payload.response as AiChatCompletionBody;
    }

    return payload;
  }

  private extractParsedObject(payload: AiChatCompletionBody): unknown | null {
    if (this.isStructuredObject(payload.parsed)) {
      return payload.parsed;
    }

    const messageParsed = payload.choices?.[0]?.message?.parsed;
    if (this.isStructuredObject(messageParsed)) {
      return messageParsed;
    }

    const content = payload.choices?.[0]?.message?.content;
    if (this.isContentBlock(content) && this.isStructuredObject(content.json)) {
      return content.json;
    }

    if (Array.isArray(content)) {
      const block = content.find((item) => this.isStructuredObject(item.json));
      return block?.json ?? null;
    }

    const topLevelContent = payload.content;
    if (
      this.isContentBlock(topLevelContent) &&
      this.isStructuredObject(topLevelContent.json)
    ) {
      return topLevelContent.json;
    }

    if (Array.isArray(topLevelContent)) {
      const block = topLevelContent.find((item) =>
        this.isStructuredObject(item.json),
      );
      if (block?.json) {
        return block.json;
      }
    }

    const outputBlock = payload.output
      ?.flatMap((item) => item.content ?? [])
      .find((item) => this.isStructuredObject(item.json));

    return outputBlock?.json ?? null;
  }

  private extractOutputText(payload: AiChatCompletionBody): string {
    const candidates = [
      this.extractChoiceMessageText(payload),
      this.extractTopLevelContentText(payload),
      payload.choices?.[0]?.text,
      payload.output_text,
      this.extractGoogleCandidateText(payload),
      this.extractResponsesOutputText(payload),
      this.extractToolCallArguments(payload),
    ];

    const text = candidates.find((candidate) => Boolean(candidate?.trim()));

    if (!text) {
      throw new AiOutputError(
        "AI_OUTPUT_EMPTY",
        "AI provider returned an empty structured output",
      );
    }

    return text.trim();
  }

  private extractChoiceMessageText(payload: AiChatCompletionBody): string | null {
    const content = payload.choices?.[0]?.message?.content;

    if (typeof content === "string") {
      return content.trim() || null;
    }

    if (this.isContentBlock(content)) {
      return this.extractBlockText(content);
    }

    if (!Array.isArray(content)) {
      return null;
    }

    const text = content
      .map((block) => this.extractBlockText(block) ?? "")
      .join("")
      .trim();

    return text || null;
  }

  private extractTopLevelContentText(payload: AiChatCompletionBody): string | null {
    const content = payload.content;

    if (typeof content === "string") {
      return content.trim() || null;
    }

    if (this.isContentBlock(content)) {
      return this.extractBlockText(content);
    }

    if (!Array.isArray(content)) {
      return null;
    }

    const text = content
      .map((block) => this.extractBlockText(block) ?? "")
      .join("")
      .trim();

    return text || null;
  }

  private extractResponsesOutputText(payload: AiChatCompletionBody): string | null {
    const text = payload.output
      ?.flatMap((item) => item.content ?? [])
      .map((block) => this.extractOutputBlockText(block) ?? "")
      .join("")
      .trim();

    return text || null;
  }

  private extractGoogleCandidateText(payload: AiChatCompletionBody): string | null {
    const text = payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    return text || null;
  }

  private extractToolCallArguments(payload: AiChatCompletionBody): string | null {
    const args = payload.choices?.[0]?.message?.tool_calls
      ?.map((toolCall) => toolCall.function?.arguments ?? "")
      .join("")
      .trim();

    return args || null;
  }

  private extractBlockText(block: AiChatCompletionContentBlock): string | null {
    const text = block.text ?? block.content ?? block.value ?? block.arguments;
    return text?.trim() || null;
  }

  private extractOutputBlockText(block: AiResponseOutputContent): string | null {
    const text = block.text ?? block.content ?? block.value;
    return text?.trim() || null;
  }

  private parseJson(value: string): unknown {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return this.parseJsonFromMarkdownOrText(value);
    }
  }

  private parseJsonFromMarkdownOrText(value: string): unknown {
    const normalized = this.stripMarkdownFence(value);
    const candidate = this.extractJsonCandidate(normalized);

    if (!candidate) {
      throw new AiOutputError(
        "AI_OUTPUT_INVALID_JSON",
        "AI provider returned invalid JSON",
      );
    }

    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      throw new AiOutputError(
        "AI_OUTPUT_INVALID_JSON",
        "AI provider returned invalid JSON",
      );
    }
  }

  private stripMarkdownFence(value: string): string {
    return value
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
  }

  private extractJsonCandidate(value: string): string | null {
    const objectStart = value.indexOf("{");
    const objectEnd = value.lastIndexOf("}");

    if (objectStart >= 0 && objectEnd > objectStart) {
      return value.slice(objectStart, objectEnd + 1);
    }

    const arrayStart = value.indexOf("[");
    const arrayEnd = value.lastIndexOf("]");

    if (arrayStart >= 0 && arrayEnd > arrayStart) {
      return value.slice(arrayStart, arrayEnd + 1);
    }

    return null;
  }

  private isStructuredObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private isContentBlock(value: unknown): value is AiChatCompletionContentBlock {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
}
