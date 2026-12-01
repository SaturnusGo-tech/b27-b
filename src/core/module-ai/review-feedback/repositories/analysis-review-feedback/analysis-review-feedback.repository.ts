import { Injectable } from "@nestjs/common";

import { ResourceNotFoundError } from "../../../../../shared/errors/exceptions/not-found/not-found.error";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import {
  SELECT_OWNED_REVIEW_FEEDBACK_SQL,
  UPSERT_OWNED_REVIEW_FEEDBACK_SQL,
} from "../../sql/analysis-review-feedback/analysis-review-feedback.sql";
import type {
  AnalysisReviewFeedbackCollection,
  AnalysisReviewItemFeedback,
  UpsertAnalysisReviewItemFeedbackInput,
} from "../../types/analysis-review-feedback/analysis-review-feedback.types";
import type { AnalysisReviewFeedbackRow } from "../../types/database/analysis-review-feedback-row.types";

@Injectable()
export class AnalysisReviewFeedbackRepository {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async listOwned(
    sessionId: string,
    userId: string,
  ): Promise<AnalysisReviewFeedbackCollection> {
    const rows = await this.database.all<AnalysisReviewFeedbackRow>(
      SELECT_OWNED_REVIEW_FEEDBACK_SQL,
      [sessionId, userId],
    );

    return {
      sessionId,
      items: rows.map((row) => this.mapRow(row)),
    };
  }

  async upsertOwned(
    input: UpsertAnalysisReviewItemFeedbackInput,
  ): Promise<AnalysisReviewItemFeedback> {
    const timestamp = new Date().toISOString();
    const row = await this.database.get<AnalysisReviewFeedbackRow>(
      UPSERT_OWNED_REVIEW_FEEDBACK_SQL,
      [
        input.sessionId,
        input.userId,
        input.scopeId,
        input.itemId,
        input.itemKind,
        input.sectionKey,
        input.vote,
        JSON.stringify(input.reasonCodes),
        input.comment,
        input.itemTitle,
        input.itemExcerpt,
        timestamp,
      ],
    );

    if (!row) {
      throw new ResourceNotFoundError("Analysis session");
    }

    return this.mapRow(row);
  }

  private mapRow(row: AnalysisReviewFeedbackRow): AnalysisReviewItemFeedback {
    return {
      sessionId: row.session_id,
      scopeId: row.scope_id,
      itemId: row.item_id,
      itemKind: row.item_kind,
      sectionKey: row.section_key,
      vote: row.vote,
      reasonCodes: this.parseReasonCodes(row.reason_codes),
      comment: row.comment,
      itemTitle: row.item_title,
      itemExcerpt: row.item_excerpt,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private parseReasonCodes(raw: string): readonly string[] {
    try {
      const parsed = JSON.parse(raw) as unknown;

      return Array.isArray(parsed)
        ? parsed.filter((value): value is string => typeof value === "string")
        : [];
    } catch {
      return [];
    }
  }
}
