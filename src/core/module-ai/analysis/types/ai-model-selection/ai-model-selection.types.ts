import type {
  AiEndpointKind,
  AiFamilyRole,
  AiModelProviderScope,
  AiModelVendor,
  AiStructuredOutputMode,
} from "../ai-completions/ai-completions.types";

export type AiModelExecutionMode = AiModelProviderScope;

export type AiModelSelectionInput = Readonly<{
  mode?: AiModelExecutionMode;
  modelId?: string | null;
}>;

export type AiModelSelection = Readonly<{
  mode: AiModelExecutionMode;
  modelId: string;
}>;

export type AiModelPoolEligibility =
  | "primary"
  | "backup"
  | "excluded";

export type AiModelPoolExclusionReason =
  | "not_selectable"
  | "wrong_provider_scope"
  | "healthcheck_not_run"
  | "healthcheck_endpoint_not_found"
  | "healthcheck_unsupported_request"
  | "healthcheck_contract_failure"
  | "healthcheck_failed";

export type AiModelPoolEntry = Readonly<{
  model: string;
  providerScope: AiModelProviderScope;
  role: AiFamilyRole;
  eligibility: AiModelPoolEligibility;
  exclusionReason: AiModelPoolExclusionReason | null;
  endpoint: string;
  endpointKind: AiEndpointKind;
  vendor: AiModelVendor;
  contextLength: number;
  maxOutputTokens: number;
  contextBudgetChars: number;
  outputTokenBudget: number;
  maxConcurrentJobsPerModel: number;
  structuredOutputMode: AiStructuredOutputMode;
  canStructuredOutput: boolean;
  canReasoningParam: boolean;
  healthcheck: Readonly<{
    ok: boolean;
    checkedAt: string | null;
    statusCode: number | null;
    code: string | null;
    failureKind?: string | null;
  }> | null;
}>;

export type AiModelExecutionPool = Readonly<{
  role: AiFamilyRole;
  mode: AiModelExecutionMode;
  primary: readonly AiModelPoolEntry[];
  backups: readonly AiModelPoolEntry[];
  excluded: readonly AiModelPoolEntry[];
}>;
