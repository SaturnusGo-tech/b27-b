import { CanActivate, ExecutionContext, Global, Injectable, Module } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { AuthController } from "./controllers/auth/auth.controller";
import { RequestUserIdService } from "./services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "./types/request-user/request-user.types";

@Injectable()
class WorkspaceAccessGuard implements CanActivate {
  constructor(private readonly users: RequestUserIdService, private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.reflector.get<boolean>("sova:independent-auth", context.getClass())) {
      this.users.assertAuthorized(context.switchToHttp().getRequest<{ headers: RequestHeaderCollection }>().headers);
    }
    return true;
  }
}

@Global()
@Module({
  controllers: [AuthController],
  providers: [RequestUserIdService, { provide: APP_GUARD, useClass: WorkspaceAccessGuard }],
  exports: [RequestUserIdService],
})
export class UserIdentityModule {}
