import type { AiModelTarget } from "../../types/ai-completions/ai-completions.types";

type MetadataValue = string | number | boolean | null;
type ErrorMetadata = Readonly<Record<string, MetadataValue>>;

type ErrorWithMetadata = Readonly<{
  code?: string;
  metadata?: ErrorMetadata;
}>;

export type AiProviderBackpressureKind =
  | "quota_exhausted"
  | "rate_limited"
  | "transport_unavailable";

const TRANSPORT_UNAVAILABLE_CAUSE_CODES = new Set([
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
]);

export function isExternalModelAccessDenied(
  error: unknown,
  target?: AiModelTarget,
): boolean {
  if (target && target.provider !== "external") {
    return false;
  }

  const metadata = readMetadataLike(error);
  const status = metadata?.status;
  if (status !== 403) {
    return false;
  }

  if (!metadata) {
    return false;
  }

  const text = metadataText(metadata);

  return (
    text.includes("does not have access to external models") ||
    text.includes("external models") && text.includes("does not have access") ||
    text.includes("нет доступа") && text.includes("external")
  );
}

export function isAiProviderTransportUnavailable(errorOrMetadata: unknown): boolean {
  const code = isErrorWithCode(errorOrMetadata) ? errorOrMetadata.code : null;
  if (code === "AI_PROVIDER_TRANSPORT_UNAVAILABLE") {
    return true;
  }

  const metadata = readMetadataLike(errorOrMetadata);
  if (!metadata) {
    return false;
  }

  if (metadata.providerBackpressureKind === "transport_unavailable") {
    return true;
  }

  const causeCode = metadata.causeCode;
  if (typeof causeCode === "string" &&
    TRANSPORT_UNAVAILABLE_CAUSE_CODES.has(causeCode)) {
    return true;
  }

  const errorCode = metadata.errorCode;
  return typeof errorCode === "string" &&
    TRANSPORT_UNAVAILABLE_CAUSE_CODES.has(errorCode);
}

export function classifyAiProviderBackpressure(
  errorOrMetadata: unknown,
): AiProviderBackpressureKind | null {
  const metadata = readMetadataLike(errorOrMetadata);
  const code = isErrorWithCode(errorOrMetadata) ? errorOrMetadata.code : null;

  if (code === "AI_PROVIDER_QUOTA_EXHAUSTED") {
    return "quota_exhausted";
  }

  if (code === "AI_PROVIDER_RATE_LIMITED") {
    return "rate_limited";
  }

  if (code === "AI_PROVIDER_TRANSPORT_UNAVAILABLE") {
    return "transport_unavailable";
  }

  if (!metadata) {
    return null;
  }

  const kind = metadata.providerBackpressureKind;
  if (
    kind === "quota_exhausted" ||
    kind === "rate_limited" ||
    kind === "transport_unavailable"
  ) {
    return kind;
  }

  if (isAiProviderTransportUnavailable(metadata)) {
    return "transport_unavailable";
  }

  if (metadata.status !== 429) {
    return null;
  }

  const text = metadataText(metadata);
  if (hasQuotaExhaustedSignal(text)) {
    return "quota_exhausted";
  }

  return "rate_limited";
}

export function isAiProviderQuotaExhausted(errorOrMetadata: unknown): boolean {
  return classifyAiProviderBackpressure(errorOrMetadata) === "quota_exhausted";
}

export function isAiProviderRateLimited(errorOrMetadata: unknown): boolean {
  return classifyAiProviderBackpressure(errorOrMetadata) === "rate_limited";
}

export function shouldStopAiFallback(error: unknown): boolean {
  const kind = classifyAiProviderBackpressure(error);
  return kind === "transport_unavailable" || kind === "quota_exhausted";
}

function readMetadataLike(value: unknown): ErrorMetadata | null {
  return readErrorMetadata(value) ?? (isMetadataRecord(value) ? value : null);
}

function readErrorMetadata(error: unknown): ErrorWithMetadata["metadata"] | null {
  if (!error || typeof error !== "object") {
    return null;
  }

  const metadata = (error as ErrorWithMetadata).metadata;
  return metadata && typeof metadata === "object" ? metadata : null;
}

function metadataText(metadata: ErrorMetadata): string {
  return Object.values(metadata)
    .filter((value): value is string => typeof value === "string")
    .join("\n")
    .toLowerCase();
}

function hasQuotaExhaustedSignal(text: string): boolean {
  return /quota\s+exceeded|daily\s+cost\s+limit|monthly\s+cost\s+limit|cost\s+limit\s+exceeded|insufficient[_\s-]?quota|billing[_\s-]?hard[_\s-]?limit|quota.*exhausted|лимит.*квот|квот.*исчерпан/i.test(text);
}

function isMetadataRecord(value: unknown): value is ErrorMetadata {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  return Object.values(value as Record<string, unknown>).every(
    (item) =>
      item === null ||
      typeof item === "string" ||
      typeof item === "number" ||
      typeof item === "boolean",
  );
}

function isErrorWithCode(error: unknown): error is ErrorWithMetadata {
  return !!error && typeof error === "object" &&
    typeof (error as ErrorWithMetadata).code === "string";
}
