import { Controller, Get, Headers, Query } from "@nestjs/common";

import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import type { AnalysisHistoryPage } from "../../types/analysis-history/analysis-history.types";
import { ListAnalysisHistoryDto } from "../../dto/list-analysis-history/list-analysis-history.dto";
import { AnalysisHistoryReadService } from "../../services/analysis-history-read/analysis-history-read.service";

@Controller("api/analysis/history")
export class AnalysisHistoryController {
  public constructor(
    private readonly history: AnalysisHistoryReadService,
    private readonly users: RequestUserIdService,
  ) {}

  @Get()
  async list(
    @Query() query: ListAnalysisHistoryDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisHistoryPage> {
    return this.history.list({
      userId: await this.users.resolve(headers),
      ...(query.limit ? { limit: query.limit } : {}),
      ...(query.cursor ? { cursor: query.cursor } : {}),
    });
  }
}
