import { Controller, Get, Headers } from "@nestjs/common";

import { RequestUserIdService } from "../../services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../types/request-user/request-user.types";

@Controller("api/auth")
export class AuthController {
  public constructor(private readonly users: RequestUserIdService) {}

  @Get("me")
  me(@Headers() headers: RequestHeaderCollection) {
    return this.users.resolveProfile(headers);
  }
}
