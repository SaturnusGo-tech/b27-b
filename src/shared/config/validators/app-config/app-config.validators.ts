import { ConfigurationError } from "../../../errors/exceptions/configuration/configuration.error";

export const assertAiBaseUrl = (raw: string): string => {
  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    throw new ConfigurationError("AI_BASE_URL must be a valid URL");
  }

  if (url.protocol !== "https:") {
    throw new ConfigurationError("AI_BASE_URL must use HTTPS");
  }

  return raw.replace(/\/+$/, "");
};

export const assertWebAppBaseUrl = (raw: string): string => {
  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    throw new ConfigurationError("SOVA_WEB_APP_BASE_URL must be a valid URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConfigurationError(
      "SOVA_WEB_APP_BASE_URL must use HTTP or HTTPS",
    );
  }

  if (url.username || url.password) {
    throw new ConfigurationError(
      "SOVA_WEB_APP_BASE_URL must not contain embedded credentials",
    );
  }

  url.hash = "";
  url.search = "";
  return url.toString().replace(/\/+$/, "");
};

export const assertHttpBodyLimit = (raw: string): string => {
  const value = raw.trim().toLowerCase();

  if (!/^[1-9][0-9]{0,5}(b|kb|mb)$/.test(value)) {
    throw new ConfigurationError(
      "SOVA_REQUEST_BODY_LIMIT must look like 512kb, 2mb, or 1048576b",
    );
  }

  return value;
};

export const assertHistoryFallbackUserId = (raw: string): string => {
  const value = raw.trim();

  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value)) {
    throw new ConfigurationError(
      "SOVA_WORKSPACE_USER_ID must use letters, digits, dots, underscores, colons, or hyphens only",
    );
  }

  return value;
};

export const assertAiProvider = (
  raw: string,
): "internal" | "external" | "internal_coder" => {
  const value = raw.trim();

  if (
    value === "internal" ||
    value === "external" ||
    value === "internal_coder"
  ) {
    return value;
  }

  throw new ConfigurationError(
    "AI_PROVIDER must be one of: internal, external, internal_coder",
  );
};
