import type { VlmStoredVisualAsset } from "../vlm-visual-source/vlm-visual-source.types";

export type VlmGenerateRequest = Readonly<{
  sessionId: string;
  scopeId: string;
  rootKey: string;
  language: "ru" | "en";
  assets: readonly VlmStoredVisualAsset[];
}>;

export type VlmGenerateSuccess = Readonly<{
  ok: true;
  requestId: string;
  responseText: string;
  extractedText: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  rawStatusCode: number;
}>;

export type VlmGenerateFailure = Readonly<{
  ok: false;
  requestId: string;
  code: string;
  safeMessage: string;
  rawStatusCode: number | null;
}>;

export type VlmGenerateResult = VlmGenerateSuccess | VlmGenerateFailure;

export type VlmApiResponse = Readonly<{
  choices?: readonly { message?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: unknown;
}>;
