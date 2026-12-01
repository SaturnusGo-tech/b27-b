import { Injectable } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AuthenticationError } from "../../../../../shared/errors/exceptions/authentication/authentication.error";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";

@Injectable()
export class AnalysisRemoteRunAuthService {
  public constructor(private readonly config: AppConfigService) {}

  assertAuthorized(headers: RequestHeaderCollection): void {
    const configuredToken = this.config.remoteRuns.serviceToken;

    if (!configuredToken) {
      throw new AuthenticationError(
        "ANALYSIS_REMOTE_RUN_AUTH_NOT_CONFIGURED",
        "Remote analysis run service token is not configured",
      );
    }

    const providedToken =
      this.readBearerToken(headers.authorization) ??
      this.readHeader(headers["x-sova-remote-run-token"]);

    if (!providedToken || !this.safeEquals(providedToken, configuredToken)) {
      throw new AuthenticationError(
        "ANALYSIS_REMOTE_RUN_AUTH_REQUIRED",
        "Remote analysis run requires valid service authentication",
      );
    }
  }

  private readBearerToken(raw: string | readonly string[] | undefined): string | null {
    const value = this.readHeader(raw);
    if (!value) {
      return null;
    }

    const match = /^Bearer\s+(.+)$/i.exec(value);
    return match?.[1]?.trim() || null;
  }

  private readHeader(raw: string | readonly string[] | undefined): string | null {
    const value = Array.isArray(raw) ? raw[0] : raw;
    return typeof value === "string" ? value.trim() || null : null;
  }

  private safeEquals(actual: string, expected: string): boolean {
    const actualBuffer = Buffer.from(actual);
    const expectedBuffer = Buffer.from(expected);

    if (actualBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return timingSafeEqual(actualBuffer, expectedBuffer);
  }
}
