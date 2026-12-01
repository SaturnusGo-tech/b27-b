import { SetMetadata } from "@nestjs/common";
import { Body, Controller, Headers, Post } from "@nestjs/common";

import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import { CreateAnalysisRemoteRunDto } from "../../dto/create-analysis-remote-run/create-analysis-remote-run.dto";
import type { AnalysisRemoteRunResponse } from "../../types/analysis-remote-run/analysis-remote-run.types";
import { AnalysisRemoteRunAuthService } from "../../services/analysis-remote-run-auth/analysis-remote-run-auth.service";
import { AnalysisRemoteRunCreateService } from "../../services/analysis-remote-run-create/analysis-remote-run-create.service";

@SetMetadata("sova:independent-auth", true)
@Controller("api/analysis/remote-runs")
export class AnalysisRemoteRunsController {
  public constructor(
    private readonly auth: AnalysisRemoteRunAuthService,
    private readonly runs: AnalysisRemoteRunCreateService,
    private readonly users: RequestUserIdService,
  ) {}

  @Post()
  async create(
    @Body() body: CreateAnalysisRemoteRunDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisRemoteRunResponse> {
    this.auth.assertAuthorized(headers);
    return this.runs.create(body, this.users.resolveService(headers));
  }
}
