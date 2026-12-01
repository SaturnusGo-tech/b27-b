import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { AnalysisSessionRecordMapperService } from "../../services/analysis-session-record-mapper/analysis-session-record-mapper.service";
import {
  SELECT_ANALYSIS_SESSION_BY_IDEMPOTENCY_KEY_SQL,
  SELECT_ANALYSIS_SESSION_BY_ID_SQL,
  SELECT_OWNED_ANALYSIS_SESSION_BY_ID_SQL,
} from "../../sql/analysis-sessions/analysis-sessions.sql";
import type { AnalysisSessionRow } from "../../types/analysis-session-row/analysis-session-row.types";
import type { AnalysisSessionRecord } from "../../types/analysis-session/analysis-session.types";

@Injectable()
export class AnalysisSessionsReaderRepository {
  public constructor(
    private readonly database: PostgresDatabaseService,
    private readonly mapper: AnalysisSessionRecordMapperService,
  ) {}

  async findBySessionId(
    sessionId: string,
  ): Promise<AnalysisSessionRecord | null> {
    return this.findOne(SELECT_ANALYSIS_SESSION_BY_ID_SQL, [sessionId]);
  }

  async findOwnedBySessionId(
    sessionId: string,
    userId: string,
  ): Promise<AnalysisSessionRecord | null> {
    return this.findOne(SELECT_OWNED_ANALYSIS_SESSION_BY_ID_SQL, [
      sessionId,
      userId,
    ]);
  }

  async findByIdempotencyKey(
    key: string,
    userId: string,
  ): Promise<AnalysisSessionRecord | null> {
    return this.findOne(SELECT_ANALYSIS_SESSION_BY_IDEMPOTENCY_KEY_SQL, [
      userId,
      key,
    ]);
  }

  async requireSession(
    sessionId: string,
    message: string,
  ): Promise<AnalysisSessionRecord> {
    const session = await this.findBySessionId(sessionId);

    if (!session) {
      throw new Error(message);
    }

    return session;
  }

  private async findOne(
    sql: string,
    params: readonly unknown[],
  ): Promise<AnalysisSessionRecord | null> {
    const row = await this.database.get<AnalysisSessionRow>(sql, params);
    return row ? this.mapper.map(row) : null;
  }
}
