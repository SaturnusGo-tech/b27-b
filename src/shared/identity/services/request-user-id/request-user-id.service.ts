import { Injectable } from "@nestjs/common";
import { createHash, timingSafeEqual } from "node:crypto";

import { USER_ID_HEADER_NAME, USER_ID_PATTERN } from "../../constants/request-user-id/request-user-id.constants";
import { AppConfigService } from "../../../config/services/app-config/app-config.service";
import { AuthenticationError } from "../../../errors/exceptions/authentication/authentication.error";
import type { RequestHeaderCollection } from "../../types/request-user/request-user.types";

@Injectable()
export class RequestUserIdService {
  constructor(private readonly config: AppConfigService) {}

  assertAuthorized(headers: RequestHeaderCollection): string {
    const token = this.config.workspace.token;
    if (!token) return this.config.workspace.userId;

    const header = headers.authorization;
    const supplied = typeof header === "string" ? /^Bearer (\S+)$/i.exec(header)?.[1] : null;
    const digest = (value: string) => createHash("sha256").update(value).digest();
    if (!supplied || !timingSafeEqual(digest(supplied), digest(token))) {
      throw new AuthenticationError("WORKSPACE_AUTH_REQUIRED", "A workspace access token is required");
    }
    const userId = headers[USER_ID_HEADER_NAME];
    if (!userId && !this.config.runtime.production) return this.config.workspace.userId;
    if (typeof userId !== "string" || !USER_ID_PATTERN.test(userId)) {
      throw new AuthenticationError("WORKSPACE_USER_REQUIRED", "A valid trusted workspace user identifier is required");
    }
    return userId;
  }

  async resolve(headers: RequestHeaderCollection): Promise<string> {
    return this.assertAuthorized(headers);
  }

  async resolveProfile(headers: RequestHeaderCollection) {
    const userId = await this.resolve(headers);
    return { userId, login: userId, displayName: userId === this.config.workspace.userId ? this.config.workspace.name : userId };
  }

  resolveForEventStream(headers: RequestHeaderCollection, _queryUserId?: string): Promise<string> {
    return this.resolve(headers);
  }

  // Remote runs authenticate their own service token before calling this method.
  resolveService(_headers: RequestHeaderCollection): string {
    return this.config.workspace.userId;
  }
}
