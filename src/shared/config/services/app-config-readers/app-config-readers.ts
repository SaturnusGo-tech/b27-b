import { homedir } from "node:os";

import { ConfigurationError } from "../../../errors/exceptions/configuration/configuration.error";

export const readRequiredString = (key: string): string => {
  const value = String(process.env[key] ?? "").trim();
  if (!value) {
    throw new ConfigurationError(`Missing required environment variable: ${key}`);
  }
  return value;
};

export const readOptionalString = (key: string): string | null => {
  const value = String(process.env[key] ?? "").trim();
  return value || null;
};

/**
 * Reads a filesystem path env var, expanding a leading `~` and `$HOME`/`${HOME}`
 * (dotenv does NOT expand shell variables, so `~/x` or `$HOME/x` would otherwise
 * be used verbatim and create a bogus literal directory).
 */
export const readOptionalPath = (key: string): string | null => {
  const raw = readOptionalString(key);
  if (!raw) return null;
  return expandHomePath(raw);
};

export const expandHomePath = (raw: string): string => {
  const home = homedir();
  if (raw === "~") return home;
  return raw
    .replace(/^~(?=\/|$)/, home)
    .replace(/^\$\{HOME\}(?=\/|$)/, home)
    .replace(/^\$HOME(?=\/|$)/, home);
};

export const readPositiveInteger = (key: string, fallback: number): number => {
  const raw = readOptionalString(key);
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ConfigurationError(
      `Environment variable ${key} must be a positive integer`,
    );
  }
  return parsed;
};

export const readOptionalPositiveInteger = (key: string): number | null => {
  const raw = readOptionalString(key);
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ConfigurationError(
      `Environment variable ${key} must be a positive integer`,
    );
  }
  return parsed;
};

export const readNonNegativeInteger = (key: string, fallback: number): number => {
  const raw = readOptionalString(key);
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new ConfigurationError(
      `Environment variable ${key} must be a non-negative integer`,
    );
  }
  return parsed;
};

export const readBoolean = (key: string, fallback: boolean): boolean => {
  const raw = readOptionalString(key)?.toLowerCase();
  if (!raw) return fallback;
  if (raw === "true" || raw === "1" || raw === "yes") return true;
  if (raw === "false" || raw === "0" || raw === "no") return false;
  throw new ConfigurationError(
    `Environment variable ${key} must be a boolean`,
  );
};

export const readStringUnion = <T extends readonly string[]>(
  key: string,
  allowed: T,
  fallback: T[number],
): T[number] => {
  const raw = readOptionalString(key);
  if (!raw) return fallback;
  if ((allowed as readonly string[]).includes(raw)) return raw as T[number];
  throw new ConfigurationError(
    `Environment variable ${key} must be one of: ${allowed.join(", ")}`,
  );
};

export const splitCsv = (raw: string | null): readonly string[] =>
  raw
    ? raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

export const splitCsvWithHomePaths = (raw: string | null): readonly string[] =>
  splitCsv(raw).map((item) => expandHomePath(item));

/**
 * Reads a comma-separated env var into a string array, falling back to the
 * provided default list when the var is unset or empty. Use for selector lists
 * that have a sensible built-in default but should be overridable from .env.
 */
export const csvOrDefault = (
  key: string,
  fallback: readonly string[],
): readonly string[] => {
  const parsed = splitCsv(readOptionalString(key));
  return parsed.length > 0 ? parsed : fallback;
};
