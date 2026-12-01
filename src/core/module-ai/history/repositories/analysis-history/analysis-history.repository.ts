import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { buildAnalysisHistoryListSql } from "../../sql/analysis-history/analysis-history.sql";
import type { AnalysisHistoryRow } from "../../types/analysis-history-row/analysis-history-row.types";
import type { AnalysisHistoryCursor } from "../../types/analysis-history/analysis-history.types";

@Injectable()
export class AnalysisHistoryRepository {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async listForUser(
    userId: string,
    limit: number,
    cursor: AnalysisHistoryCursor | null,
  ): Promise<readonly AnalysisHistoryRow[]> {
    const cursorPredicate = cursor ? " AND history.history_number < $2" : "";
    const params = cursor
      ? [userId, cursor.historyNumber, limit]
      : [userId, limit];
    const limitIndex = cursor ? "$3" : "$2";

    return this.database.all<AnalysisHistoryRow>(
      buildAnalysisHistoryListSql(cursorPredicate, limitIndex),
      params,
    );
  }
}
