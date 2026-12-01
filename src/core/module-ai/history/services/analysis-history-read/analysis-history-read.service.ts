import { Injectable } from "@nestjs/common";

import { DEFAULT_HISTORY_PAGE_SIZE } from "../../constants/analysis-history/analysis-history.constants";
import type { AnalysisHistoryPage } from "../../types/analysis-history/analysis-history.types";
import { AnalysisHistoryRepository } from "../../repositories/analysis-history/analysis-history.repository";
import { AnalysisHistoryCursorService } from "../analysis-history-cursor/analysis-history-cursor.service";
import { AnalysisHistoryRecordMapperService } from "../analysis-history-record-mapper/analysis-history-record-mapper.service";


@Injectable()
export class AnalysisHistoryReadService {
  public constructor(
    private readonly repository: AnalysisHistoryRepository,
    private readonly cursors: AnalysisHistoryCursorService,
    private readonly mapper: AnalysisHistoryRecordMapperService,
  ) {}

  async list(params: Readonly<{
    userId: string;
    limit?: number;
    cursor?: string;
  }>): Promise<AnalysisHistoryPage> {
    const pageSize = params.limit ?? DEFAULT_HISTORY_PAGE_SIZE;
    const cursor = this.cursors.decode(params.cursor);
    const rows = await this.repository.listForUser(
      params.userId,
      pageSize + 1,
      cursor,
    );
    const visibleRows = rows.slice(0, pageSize);
    const lastVisibleRow = visibleRows.at(-1);

    return {
      items: visibleRows.map((row) => this.mapper.map(row)),
      nextCursor:
        rows.length > pageSize && lastVisibleRow
          ? this.cursors.encode({ historyNumber: lastVisibleRow.history_number })
          : null,
    };
  }
}
