import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import {
  SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINT_SQL,
  SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINTS_SQL,
  UPSERT_ANALYSIS_SCOPE_STEP_CHECKPOINT_SQL,
} from "../../sql/analysis-scope-checkpoints/analysis-scope-checkpoints.sql";
import type {
  AnalysisScopeCheckpointKey,
  AnalysisScopeCheckpointPayload,
  AnalysisScopeCheckpointRecord,
  AnalysisScopeCheckpointRow,
  AnalysisScopeCheckpointStatus,
} from "../../types/analysis-scope-checkpoint/analysis-scope-checkpoint.types";
import type { AnalysisAgentObservation } from "../../../agent/types/analysis-agent/analysis-agent.types";

@Injectable()
export class AnalysisScopeCheckpointsRepository {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async saveCompleted(input: Readonly<{
    sessionId: string;
    scopeId: string;
    checkpointKey: AnalysisScopeCheckpointKey;
    payload: AnalysisScopeCheckpointPayload;
    observation?: AnalysisAgentObservation | null;
  }>): Promise<void> {
    const timestamp = new Date().toISOString();
    await this.database.run(UPSERT_ANALYSIS_SCOPE_STEP_CHECKPOINT_SQL, [
      input.sessionId,
      input.scopeId,
      input.checkpointKey,
      "completed",
      JSON.stringify(input.payload),
      JSON.stringify(input.observation ?? null),
      timestamp,
      timestamp,
    ]);
  }

  async findScope(
    sessionId: string,
    scopeId: string,
  ): Promise<ReadonlyMap<AnalysisScopeCheckpointKey, AnalysisScopeCheckpointRecord>> {
    const rows = await this.database.all<AnalysisScopeCheckpointRow>(
      SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINTS_SQL,
      [sessionId, scopeId],
    );
    return new Map(rows.map((row) => [row.checkpoint_key, this.map(row)]));
  }

  async findOne(
    sessionId: string,
    scopeId: string,
    checkpointKey: AnalysisScopeCheckpointKey,
  ): Promise<AnalysisScopeCheckpointRecord | null> {
    const row = await this.database.get<AnalysisScopeCheckpointRow>(
      SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINT_SQL,
      [sessionId, scopeId, checkpointKey],
    );
    return row ? this.map(row) : null;
  }

  private map(row: AnalysisScopeCheckpointRow): AnalysisScopeCheckpointRecord {
    return {
      sessionId: row.session_id,
      scopeId: row.scope_id,
      checkpointKey: row.checkpoint_key,
      status: this.mapStatus(row.status),
      payload: JSON.parse(row.payload_json) as AnalysisScopeCheckpointPayload,
      observation: row.observation_json
        ? (JSON.parse(row.observation_json) as AnalysisAgentObservation)
        : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapStatus(status: string): AnalysisScopeCheckpointStatus {
    return status === "completed" ? "completed" : "completed";
  }
}
