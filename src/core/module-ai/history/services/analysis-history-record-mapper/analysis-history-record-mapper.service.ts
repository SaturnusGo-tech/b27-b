import { Injectable } from "@nestjs/common";

import {
  FALLBACK_HISTORY_TASK_TITLE,
  HISTORY_KEY_PREFIX,
} from "../../constants/analysis-history/analysis-history.constants";
import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import { AnalysisAgentMetadataService } from "../../../agent/services/analysis-agent-metadata/analysis-agent-metadata.service";
import type { RequirementsReviewArtifact } from "../../../analysis/types/requirements-review/requirements-review.types";
import type { CreateAnalysisSessionInput } from "../../../sessions/types/analysis-session/analysis-session.types";
import type { AnalysisHistoryItem } from "../../types/analysis-history/analysis-history.types";
import type { AnalysisHistoryRow } from "../../types/analysis-history-row/analysis-history-row.types";


@Injectable()
export class AnalysisHistoryRecordMapperService {
  public constructor(private readonly agentMetadata: AnalysisAgentMetadataService) {}

  map(row: AnalysisHistoryRow): AnalysisHistoryItem {
    const request = JSON.parse(row.request_json) as CreateAnalysisSessionInput;
    const result = row.result_json
      ? (JSON.parse(row.result_json) as AnalysisResultArtifact)
      : null;
    const firstScope = result?.scopes[0];
    const reviews = result
      ? result.scopes
          .map((scope) => scope.requirementsReview)
          .filter((review): review is RequirementsReviewArtifact => Boolean(review))
      : [];

    return {
      sessionId: row.session_id,
      historyKey: `${HISTORY_KEY_PREFIX}-${row.history_number}`,
      mode: row.mode,
      status: row.status,
      taskTitle:
        firstScope?.trackerTitle?.trim() ||
        firstScope?.trackerKey ||
        request.trackerReferences[0]?.reference ||
        FALLBACK_HISTORY_TASK_TITLE,
      displayName: request.displayName ?? this.defaultDisplayName(request),
      executor: {
        userId: row.user_id,
        displayName: null,
        avatarUrl: null,
      },
      agentMode: this.agentMetadata.build({
        mode: row.mode,
        modelSelection: request.modelSelection,
      }),
      hasRequirementsReview: reviews.length > 0,
      hasTestCases: Boolean(result?.testCases?.cases.length),
      tmsTestPlanUrl: this.resolveTmsTestPlanUrl(result),
      startedAt: row.created_at,
      completedAt: row.completed_at,
    };
  }

  private resolveTmsTestPlanUrl(result: AnalysisResultArtifact | null): string | null {
    const rootUrl = result?.tmsPublication?.planPublication?.testPlanUrl;
    if (rootUrl) return rootUrl;

    for (const scope of result?.scopes ?? []) {
      const scopeUrl = scope.tmsPublication?.planPublication?.testPlanUrl;
      if (scopeUrl) return scopeUrl;
    }

    return null;
  }

  private defaultDisplayName(request: CreateAnalysisSessionInput): string {
    return "V1";
  }
}
