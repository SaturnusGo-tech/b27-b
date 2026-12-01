import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Put,
} from "@nestjs/common";

import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import { UpsertReviewItemFeedbackDto } from "../../dto/upsert-review-item-feedback/upsert-review-item-feedback.dto";
import { AnalysisReviewFeedbackService } from "../../services/analysis-review-feedback/analysis-review-feedback.service";
import type {
  AnalysisReviewFeedbackCollection,
  AnalysisReviewItemFeedback,
} from "../../types/analysis-review-feedback/analysis-review-feedback.types";

@Controller("api/analysis/sessions")
export class AnalysisReviewFeedbackController {
  public constructor(
    private readonly service: AnalysisReviewFeedbackService,
    private readonly users: RequestUserIdService,
  ) {}

  @Get(":sessionId/review-feedback")
  async list(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisReviewFeedbackCollection> {
    return this.service.list(sessionId, await this.users.resolve(headers));
  }

  @Put(":sessionId/review-feedback/:itemId")
  async upsert(
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
    @Param("itemId") itemId: string,
    @Body() body: UpsertReviewItemFeedbackDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<AnalysisReviewItemFeedback> {
    return this.service.upsert(
      sessionId,
      await this.users.resolve(headers),
      itemId,
      body,
    );
  }
}
