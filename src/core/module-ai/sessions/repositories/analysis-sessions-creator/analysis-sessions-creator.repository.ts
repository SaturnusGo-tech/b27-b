import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import {
  DELETE_ANALYSIS_SESSION_SQL,
  INSERT_ANALYSIS_HISTORY_ENTRY_SQL,
  INSERT_ANALYSIS_SESSION_IDEMPOTENCY_SQL,
  INSERT_ANALYSIS_SESSION_SQL,
  SELECT_ANALYSIS_SESSION_IDEMPOTENCY_SQL,
} from "../../sql/analysis-sessions/analysis-sessions.sql";
import type { IdempotencyReservationRow } from "../../types/database/analysis-session-repository-row.types";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import type {
  AnalysisSessionRecord,
  CreateAnalysisSessionInput,
} from "../../types/analysis-session/analysis-session.types";
import { AnalysisSessionsReaderRepository } from "../analysis-sessions-reader/analysis-sessions-reader.repository";

@Injectable()
export class AnalysisSessionsCreatorRepository {
  public constructor(
    private readonly database: PostgresDatabaseService,
    private readonly reader: AnalysisSessionsReaderRepository,
  ) {}

  async create(
    sessionId: string,
    userId: string,
    input: CreateAnalysisSessionInput,
  ): Promise<AnalysisSessionRecord> {
    return this.database.transaction(async () => {
      const timestamp = new Date().toISOString();
      await this.database.run(INSERT_ANALYSIS_SESSION_SQL, [
        sessionId,
        userId,
        input.mode,
        AnalysisSessionStatus.Created,
        "session_created",
        JSON.stringify(input),
        timestamp,
        timestamp,
      ]);

      if (input.idempotencyKey) {
        const existing = await this.reserveIdempotencyKey(
          sessionId,
          userId,
          input.idempotencyKey,
          timestamp,
        );

        if (existing) {
          return existing;
        }
      }

      await this.database.run(INSERT_ANALYSIS_HISTORY_ENTRY_SQL, [
        timestamp,
        sessionId,
      ]);

      return this.reader.requireSession(
        sessionId,
        "Inserted analysis session could not be read back",
      );
    });
  }

  private async reserveIdempotencyKey(
    sessionId: string,
    userId: string,
    idempotencyKey: string,
    timestamp: string,
  ): Promise<AnalysisSessionRecord | null> {
    await this.database.run(INSERT_ANALYSIS_SESSION_IDEMPOTENCY_SQL, [
      userId,
      idempotencyKey,
      sessionId,
      timestamp,
    ]);

    const reservation = await this.database.get<IdempotencyReservationRow>(
      SELECT_ANALYSIS_SESSION_IDEMPOTENCY_SQL,
      [userId, idempotencyKey],
    );

    if (!reservation) {
      throw new Error(
        "Analysis session idempotency reservation was not created",
      );
    }

    if (reservation.session_id === sessionId) {
      return null;
    }

    await this.database.run(DELETE_ANALYSIS_SESSION_SQL, [sessionId]);
    return this.reader.requireSession(
      reservation.session_id,
      "Concurrent analysis session could not be read back",
    );
  }
}
