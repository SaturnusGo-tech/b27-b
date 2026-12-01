import type { AiModelProviderScope } from "../../analysis/types/ai-completions/ai-completions.types";

export type AiProviderReadinessStatus =
  | "ready"
  | "waiting"
  | "blocked"
  | "disabled"
  | "unknown";

export type AiProviderReadinessSnapshot = Readonly<{
  providerScope: AiModelProviderScope;
  status: AiProviderReadinessStatus;
  ok: boolean;
  retryable: boolean;
  checkedAt: string | null;
  nextCheckAt: string | null;
  endpoint: string;
  statusCode: number | null;
  code: string | null;
  message: string;
  reason: string | null;
  blockedUntil: string | null;
}>;

export type AiProviderReadinessProbeOptions = Readonly<{
  force?: boolean;
  reason: string;
}>;
