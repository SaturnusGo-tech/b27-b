export async function readAiChatCompletionErrorMetadata(
  response: Response,
): Promise<Readonly<Record<string, string | number | boolean | null>>> {
  const metadata: Record<string, string | number | boolean | null> = {
    upstreamStatusText: response.statusText || null,
    upstreamContentType: response.headers.get("content-type"),
    upstreamRetryAfter: response.headers.get("retry-after"),
  };

  let responseText = "";
  try {
    responseText = await response.text();
  } catch {
    metadata.upstreamBodyReadFailed = true;
    return metadata;
  }

  const trimmed = responseText.trim();
  if (!trimmed) {
    return metadata;
  }

  const parsed = tryParseJson(trimmed);
  Object.assign(metadata, extractUpstreamErrorMetadata(parsed));
  metadata.upstreamBodyPreview = safePreview(
    parsed === null ? trimmed : JSON.stringify(parsed),
  );

  return metadata;
}

function extractUpstreamErrorMetadata(
  value: unknown,
): Readonly<Record<string, string | number | boolean | null>> {
  if (typeof value === "string") {
    return { upstreamErrorMessage: safePreview(value, 500) };
  }

  if (!isRecord(value)) {
    return {};
  }

  const source = resolveUpstreamErrorSource(value);
  const message = firstString(source, [
    "message",
    "detail",
    "error_description",
    "safeMessage",
  ]);
  const code = firstString(source, ["code", "type"]);
  const requestId = firstString(value, ["request_id", "requestId"]);

  return {
    ...(message ? { upstreamErrorMessage: safePreview(message, 500) } : {}),
    ...(code ? { upstreamErrorCode: safePreview(code, 200) } : {}),
    ...(requestId ? { upstreamRequestId: safePreview(requestId, 200) } : {}),
  };
}

function resolveUpstreamErrorSource(
  value: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  if (isRecord(value.error)) {
    return value.error;
  }

  if (isRecord(value.response)) {
    return isRecord(value.response.error)
      ? value.response.error
      : value.response;
  }

  return value;
}

function firstString(
  value: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): string | null {
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  return null;
}

function safePreview(value: string, limit = 2_000): string {
  const redacted = value
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(
      /(["']?(?:authorization|api[_-]?key|token|secret)["']?\s*[:=]\s*["'])([^"']+)(["'])/gi,
      "$1[redacted]$3",
    );

  return redacted.length > limit
    ? `${redacted.slice(0, limit)}...`
    : redacted;
}

function tryParseJson(value: string): unknown | null {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
