import { SetMetadata } from "@nestjs/common";
import { Controller, Get, Header, Headers } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";

import { AppConfigService } from "../../../config/services/app-config/app-config.service";
import { AuthenticationError } from "../../../errors/exceptions/authentication/authentication.error";
import type { RequestHeaderCollection } from "../../../identity/types/request-user/request-user.types";
import { AppMetricsService } from "../../services/app-metrics/app-metrics.service";

@SetMetadata("sova:independent-auth", true)
@Controller("api/internal/metrics")
export class MetricsController {
  public constructor(
    private readonly config: AppConfigService,
    private readonly metrics: AppMetricsService,
  ) {}

  @Get()
  @Header("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
  async get(@Headers() headers: RequestHeaderCollection): Promise<string> {
    this.assertAuthorized(headers);
    return this.metrics.render();
  }

  private assertAuthorized(headers: RequestHeaderCollection): void {
    const expected = this.config.security.metricsToken;

    if (!expected) {
      throw new AuthenticationError(
        "INTERNAL_METRICS_AUTH_NOT_CONFIGURED",
        "Internal metrics authentication is not configured",
      );
    }

    const actual =
      this.readBearer(headers.authorization) ??
      this.readHeader(headers["x-sova-internal-token"]);

    if (!actual || !this.safeEquals(actual, expected)) {
      throw new AuthenticationError(
        "INTERNAL_METRICS_AUTH_REQUIRED",
        "Internal metrics authentication is required",
      );
    }
  }

  private readBearer(raw: string | readonly string[] | undefined): string | null {
    const value = this.readHeader(raw);
    const match = value ? /^Bearer\s+(.+)$/i.exec(value) : null;
    return match?.[1]?.trim() || null;
  }

  private readHeader(raw: string | readonly string[] | undefined): string | null {
    const value = Array.isArray(raw) ? raw[0] : raw;
    return typeof value === "string" ? value.trim() || null : null;
  }

  private safeEquals(actual: string, expected: string): boolean {
    const actualBuffer = Buffer.from(actual);
    const expectedBuffer = Buffer.from(expected);
    return actualBuffer.length === expectedBuffer.length
      ? timingSafeEqual(actualBuffer, expectedBuffer)
      : false;
  }
}
