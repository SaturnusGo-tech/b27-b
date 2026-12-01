import { Injectable } from "@nestjs/common";

import { PersistenceError } from "../../../../../shared/errors/exceptions/persistence/persistence.error";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import {
  INSERT_ANALYSIS_PROGRESS_EVENT_SQL,
  SELECT_ANALYSIS_PROGRESS_EVENTS_AFTER_SQL,
  SELECT_ANALYSIS_PROGRESS_EVENTS_AFTER_LIMIT_SQL,
  UPDATE_ANALYSIS_SESSION_EVENT_SEQUENCE_SQL,
} from "../../sql/progress-events/progress-events.sql";
import type {
  EventSequenceRow,
  ProgressEventRow,
} from "../../types/database/progress-event-row.types";
import type {
  ProgressEvent,
  ProgressEventDraft,
  ProgressPayload,
} from "../../types/progress-event/progress-event.types";

@Injectable()
export class ProgressEventsRepository {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async append(
    sessionId: string,
    draft: ProgressEventDraft,
  ): Promise<ProgressEvent> {
    return this.database.transaction(async () => {
      const updatedAt = new Date().toISOString();
      const sequence = await this.database.get<EventSequenceRow>(
        UPDATE_ANALYSIS_SESSION_EVENT_SEQUENCE_SQL,
        [updatedAt, sessionId],
      );

      if (!sequence) {
        throw new PersistenceError(
          "PROGRESS_SESSION_NOT_FOUND",
          "Progress event target session does not exist",
          { sessionId },
        );
      }

      const timestamp = new Date().toISOString();
      await this.database.run(INSERT_ANALYSIS_PROGRESS_EVENT_SQL, [
        sessionId,
        sequence.event_sequence,
        timestamp,
        draft.eventType,
        draft.stage,
        draft.status,
        draft.message,
        draft.payload ? JSON.stringify(draft.payload) : null,
      ]);

      return {
        sessionId,
        sequence: sequence.event_sequence,
        timestamp,
        eventType: draft.eventType,
        stage: draft.stage,
        status: draft.status,
        message: draft.message,
        payload: draft.payload ?? null,
      };
    });
  }

  async listAfter(
    sessionId: string,
    afterSequence: number,
  ): Promise<readonly ProgressEvent[]> {
    const rows = await this.database.all<ProgressEventRow>(
      SELECT_ANALYSIS_PROGRESS_EVENTS_AFTER_SQL,
      [sessionId, afterSequence],
    );

    return rows.map((row) => this.map(row));
  }

  async listAfterLimit(
    sessionId: string,
    afterSequence: number,
    limit: number,
  ): Promise<readonly ProgressEvent[]> {
    const rows = await this.database.all<ProgressEventRow>(
      SELECT_ANALYSIS_PROGRESS_EVENTS_AFTER_LIMIT_SQL,
      [sessionId, afterSequence, limit],
    );

    return rows.map((row) => this.map(row));
  }

  private map(row: ProgressEventRow): ProgressEvent {
    return {
      sessionId: row.session_id,
      sequence: row.sequence,
      timestamp: row.timestamp,
      eventType: row.event_type,
      stage: row.stage,
      status: row.status,
      message: row.message,
      payload: row.payload_json
        ? (JSON.parse(row.payload_json) as ProgressPayload)
        : null,
    };
  }
}
