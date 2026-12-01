export type AnalysisProblemSource = "ai_healthcheck" | "ai_runtime";

export type AnalysisProblemSeverity = "warning" | "critical";

export type AnalysisProblemStatus = "active" | "resolved";

export type AnalysisProblemDetails = Readonly<
  Record<string, string | number | boolean | null>
>;

export type AnalysisProblem = Readonly<{
  id: string;
  source: AnalysisProblemSource;
  severity: AnalysisProblemSeverity;
  status: AnalysisProblemStatus;
  title: string;
  message: string;
  code: string;
  model: string | null;
  provider: string | null;
  role: string | null;
  statusCode: number | null;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  details: AnalysisProblemDetails;
}>;

export type AnalysisProblemsSummary = Readonly<{
  generatedAt: string;
  total: number;
  criticalCount: number;
  warningCount: number;
  problems: readonly AnalysisProblem[];
}>;

export type AiModelHealthcheckFailureKind =
  | "network"
  | "timeout"
  | "endpoint_not_found"
  | "unsupported_request"
  | "contract_failure"
  | "provider_http"
  | "quota_exhausted"
  | "rate_limited"
  | "backpressure_suppressed"
  | "model_unavailable";

export type AiModelHealthcheckStatus = Readonly<{
  model: string;
  providerScope: "internal" | "external";
  endpoint: string;
  ok: boolean;
  checkedAt: string | null;
  durationMs: number | null;
  statusCode: number | null;
  code: string | null;
  message: string | null;
  reason: string | null;
  failureKind?: AiModelHealthcheckFailureKind | null;
}>;

export type AiModelHealthcheckSummary = Readonly<{
  generatedAt: string;
  running: boolean;
  okCount: number;
  failedCount: number;
  models: readonly AiModelHealthcheckStatus[];
}>;
