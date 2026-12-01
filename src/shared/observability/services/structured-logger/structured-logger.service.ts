import { Injectable, Logger } from "@nestjs/common";

import { RedactionService } from "../../../errors/services/redaction/redaction.service";
import { RequestContextService } from "../request-context/request-context.service";
import type { StructuredLogFields } from "../../types/structured-logger/structured-logger.types";

@Injectable()
export class StructuredLoggerService {
  private readonly logger = new Logger("SovaStructured");

  public constructor(
    private readonly context: RequestContextService,
    private readonly redaction: RedactionService,
  ) {}

  info(message: string, fields: StructuredLogFields = {}): void {
    this.write("info", message, fields);
  }

  warn(message: string, fields: StructuredLogFields = {}): void {
    this.write("warn", message, fields);
  }

  error(message: string, fields: StructuredLogFields = {}): void {
    this.write("error", message, fields);
  }

  private write(
    level: "info" | "warn" | "error",
    message: string,
    fields: StructuredLogFields,
  ): void {
    const payload = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...this.context.get(),
      ...fields,
    };
    const safe = this.redaction.redact(JSON.stringify(payload));

    if (level === "error") {
      this.logger.error(safe);
      return;
    }
    if (level === "warn") {
      this.logger.warn(safe);
      return;
    }
    this.logger.log(safe);
  }
}
