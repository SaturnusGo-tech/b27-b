import { Injectable } from "@nestjs/common";

import type { UpsertReviewItemFeedbackDto } from "../../dto/upsert-review-item-feedback/upsert-review-item-feedback.dto";
import { AnalysisReviewFeedbackRepository } from "../../repositories/analysis-review-feedback/analysis-review-feedback.repository";
import type {
  AnalysisReviewFeedbackCollection,
  AnalysisReviewItemFeedback,
} from "../../types/analysis-review-feedback/analysis-review-feedback.types";

@Injectable()
export class AnalysisReviewFeedbackService {
  public constructor(
    private readonly repository: AnalysisReviewFeedbackRepository,
  ) {}

  list(
    sessionId: string,
    userId: string,
  ): Promise<AnalysisReviewFeedbackCollection> {
    return this.repository.listOwned(sessionId, userId);
  }

  upsert(
    sessionId: string,
    userId: string,
    itemId: string,
    dto: UpsertReviewItemFeedbackDto,
  ): Promise<AnalysisReviewItemFeedback> {
    return this.repository.upsertOwned({
      sessionId,
      userId,
      itemId,
      scopeId: dto.scopeId.trim(),
      itemKind: dto.itemKind,
      sectionKey: dto.sectionKey?.trim() || null,
      vote: dto.vote,
      reasonCodes:
        dto.vote === "negative" ? this.normalizeReasonCodes(dto.reasonCodes) : [],
      comment: dto.vote === "negative" ? dto.comment.trim() : "",
      itemTitle: dto.itemTitle.trim(),
      itemExcerpt: dto.itemExcerpt.trim(),
    });
  }

  private normalizeReasonCodes(values: readonly string[]): readonly string[] {
    return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  }
}
