import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import type { Response } from "express";

import { AppError } from "../../exceptions/app-error/app-error";
import { RedactionService } from "../../services/redaction/redaction.service";
import { StructuredLoggerService } from "../../../observability/services/structured-logger/structured-logger.service";

type ErrorResponse = Readonly<{
  code: string;
  message: string;
  metadata?: Readonly<Record<string, string | number | boolean | null>>;
}>;

@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  public constructor(
    private readonly redaction: RedactionService,
    private readonly logger: StructuredLoggerService,
  ) {}

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const mapped = this.mapError(error);
    const safeError = this.redaction.redact(error);
    const fields = {
      code: mapped.body.code,
      httpStatus: mapped.status,
      error: safeError,
      ...(error instanceof AppError
        ? {
            category: error.category,
            retryable: error.retryable,
          }
        : {}),
    };

    if (mapped.status >= 500) {
      this.logger.error("HTTP request failed", fields);
    } else {
      this.logger.warn("HTTP request rejected", fields);
    }

    response.status(mapped.status).json(mapped.body);
  }

  private mapError(error: unknown): { status: number; body: ErrorResponse } {
    if (error instanceof AppError) {
      return {
        status: error.httpStatus,
        body: {
          code: error.code,
          message: error.safeMessage,
          ...(error.metadata
            ? { metadata: this.redaction.redactMetadata(error.metadata) }
            : {}),
        },
      };
    }

    if (error instanceof HttpException) {
      const status = error.getStatus();
      const body = error.getResponse();
      const message =
        typeof body === "object" && body !== null && "message" in body
          ? String((body as { message: unknown }).message)
          : error.message;

      return {
        status,
        body: {
          code:
            status === HttpStatus.BAD_REQUEST
              ? "REQUEST_VALIDATION_FAILED"
              : "HTTP_EXCEPTION",
          message,
        },
      };
    }

    return {
      status: 500,
      body: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Unexpected backend error",
      },
    };
  }
}
