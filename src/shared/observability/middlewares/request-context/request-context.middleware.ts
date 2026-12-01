import { Injectable, NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";

import { RequestContextService } from "../../services/request-context/request-context.service";

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  public constructor(private readonly context: RequestContextService) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const requestId = this.header(request, "x-request-id") ?? randomUUID();
    const correlationId = this.header(request, "x-correlation-id") ?? requestId;

    response.setHeader("X-Request-ID", requestId);
    response.setHeader("X-Correlation-ID", correlationId);

    this.context.run({ requestId, correlationId }, next);
  }

  private header(request: Request, name: string): string | null {
    const value = request.header(name)?.trim();
    return value || null;
  }
}
