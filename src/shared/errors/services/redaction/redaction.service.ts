import { Injectable } from "@nestjs/common";

import { REDACTION_PATTERNS } from "../../constants/redaction/redaction.constants";

@Injectable()
export class RedactionService {
  redact(input: unknown): string {
    const raw = input instanceof Error ? input.message : String(input ?? "");
    return REDACTION_PATTERNS.reduce((value, pattern) => value.replace(pattern, "[REDACTED]"), raw);
  }

  redactMetadata(
    metadata: Readonly<Record<string, string | number | boolean | null>> | undefined,
  ): Readonly<Record<string, string | number | boolean | null>> | undefined {
    if (!metadata) {
      return undefined;
    }

    return Object.fromEntries(
      Object.entries(metadata).map(([key, value]) => [
        key,
        this.isSensitiveKey(key) ? "[REDACTED]" : this.redactScalar(value),
      ]),
    );
  }

  private redactScalar(value: string | number | boolean | null): string | number | boolean | null {
    return typeof value === "string" ? this.redact(value) : value;
  }

  private isSensitiveKey(key: string): boolean {
    return /(?:cookie|session|csrf|xsrf|auth|authorization|oauth|token|secret|password|passwd|api[_-]?key)/i.test(key);
  }
}
