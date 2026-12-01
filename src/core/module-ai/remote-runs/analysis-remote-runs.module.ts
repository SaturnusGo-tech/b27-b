import { Module } from "@nestjs/common";

import { AppConfigModule } from "../../../shared/config/app-config.module";
import { UserIdentityModule } from "../../../shared/identity/user-identity.module";
import { AnalysisSessionsModule } from "../sessions/analysis-sessions.module";
import { AnalysisRemoteRunsController } from "./controllers/analysis-remote-runs/analysis-remote-runs.controller";
import { AnalysisRemoteRunAuthService } from "./services/analysis-remote-run-auth/analysis-remote-run-auth.service";
import { AnalysisRemoteRunCatalogService } from "./services/analysis-remote-run-catalog/analysis-remote-run-catalog.service";
import { AnalysisRemoteRunCreateService } from "./services/analysis-remote-run-create/analysis-remote-run-create.service";

@Module({
  imports: [AppConfigModule, UserIdentityModule, AnalysisSessionsModule],
  controllers: [AnalysisRemoteRunsController],
  providers: [
    AnalysisRemoteRunAuthService,
    AnalysisRemoteRunCatalogService,
    AnalysisRemoteRunCreateService,
  ],
})
export class AnalysisRemoteRunsModule {}
