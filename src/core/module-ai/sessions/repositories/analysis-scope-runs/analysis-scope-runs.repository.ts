import { Injectable } from "@nestjs/common";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import type {
  ActiveScopeReservationRow,
  ScopeCollisionRow,
  ScopeRunCountRow,
} from "../../types/database/analysis-session-repository-row.types";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type { AnalysisScopeFingerprint } from "../../types/analysis-scope-fingerprint/analysis-scope-fingerprint.types";
import type {
  AnalysisSessionScopeCollision,
  AnalysisSessionScopeCollisionType,
} from "../../types/analysis-session-preflight/analysis-session-preflight.types";
import type { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import type { AnalysisStage } from "../../types/analysis-stage/analysis-stage";
import {
  DELETE_ACTIVE_SCOPE_RESERVATIONS_BY_SESSION_SQL,
  DELETE_TERMINAL_ACTIVE_SCOPE_RESERVATIONS_SQL,
  INSERT_ACTIVE_SCOPE_RESERVATION_SQL,
  INSERT_ANALYSIS_SCOPE_RUN_SQL,
  SELECT_ANALYSIS_SCOPE_RUN_COUNTS_SQL,
  SELECT_ACTIVE_SCOPE_RESERVATION_SQL,
  SELECT_EXACT_ACTIVE_SCOPE_COLLISIONS_SQL,
  SELECT_EXACT_COMPLETED_SCOPE_COLLISIONS_SQL,
  SELECT_SAME_ROOT_ACTIVE_SCOPE_COLLISIONS_SQL,
  SELECT_SAME_ROOT_COMPLETED_SCOPE_COLLISIONS_SQL,
} from "../../sql/analysis-scope-runs/analysis-scope-runs.sql";

@Injectable()
export class AnalysisScopeRunsRepository {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async registerCreatedSessionScopes(
    sessionId: string,
    scopes: readonly AnalysisScopeFingerprint[],
  ): Promise<void> {
    await this.database.transaction(async () => {
      await this.clearTerminalReservations();
      const timestamp = new Date().toISOString();

      for (const scope of scopes) {
        await this.database.run(INSERT_ANALYSIS_SCOPE_RUN_SQL, [
          sessionId,
          scope.scopeId,
          scope.trackerKey,
          scope.fingerprint,
          timestamp,
        ]);
        await this.reserveActiveScope(sessionId, scope, timestamp);
      }
    });
  }

  async releaseActiveReservations(sessionId: string): Promise<void> {
    await this.database.run(DELETE_ACTIVE_SCOPE_RESERVATIONS_BY_SESSION_SQL, [
      sessionId,
    ]);
  }

  async findPreflightCollisions(
    scopes: readonly AnalysisScopeFingerprint[],
  ): Promise<ReadonlyMap<string, readonly AnalysisSessionScopeCollision[]>> {
    await this.clearTerminalReservations();
    const collisionsByScopeId = new Map<string, readonly AnalysisSessionScopeCollision[]>();

    for (const scope of scopes) {
      const collisions = [
        ...(await this.findCollisions(
          SELECT_EXACT_ACTIVE_SCOPE_COLLISIONS_SQL,
          [scope.fingerprint],
          "exact_active_duplicate",
        )),
        ...(await this.findCollisions(
          SELECT_EXACT_COMPLETED_SCOPE_COLLISIONS_SQL,
          [scope.fingerprint],
          "exact_completed_duplicate",
        )),
        ...(await this.findCollisions(
          SELECT_SAME_ROOT_ACTIVE_SCOPE_COLLISIONS_SQL,
          [scope.trackerKey, scope.fingerprint],
          "same_root_active_overlap",
        )),
        ...(await this.findCollisions(
          SELECT_SAME_ROOT_COMPLETED_SCOPE_COLLISIONS_SQL,
          [scope.trackerKey, scope.fingerprint],
          "same_root_completed_overlap",
        )),
      ];

      collisionsByScopeId.set(scope.scopeId, this.dedupeCollisions(collisions));
    }

    return collisionsByScopeId;
  }

  async countRunsByTrackerKeys(
    trackerKeys: readonly string[],
  ): Promise<ReadonlyMap<string, number>> {
    const uniqueTrackerKeys = [...new Set(
      trackerKeys.map((key) => key.trim()).filter(Boolean),
    )];
    if (uniqueTrackerKeys.length === 0) return new Map();

    const rows = await this.database.all<ScopeRunCountRow>(
      SELECT_ANALYSIS_SCOPE_RUN_COUNTS_SQL,
      [uniqueTrackerKeys],
    );

    return new Map(
      rows.map((row) => [
        row.source_issue_key,
        Number(row.runs_count) || 0,
      ]),
    );
  }

  private async reserveActiveScope(
    sessionId: string,
    scope: AnalysisScopeFingerprint,
    timestamp: string,
  ): Promise<void> {
    await this.database.run(INSERT_ACTIVE_SCOPE_RESERVATION_SQL, [
      scope.fingerprint,
      sessionId,
      scope.scopeId,
      scope.trackerKey,
      timestamp,
    ]);

    const reservation = await this.database.get<ActiveScopeReservationRow>(
      SELECT_ACTIVE_SCOPE_RESERVATION_SQL,
      [scope.fingerprint],
    );

    if (!reservation) {
      throw new Error("Active analysis scope reservation was not created");
    }

    if (reservation.session_id !== sessionId) {
      throw new StateConflictError(
        "ANALYSIS_SCOPE_ALREADY_RUNNING",
        `An identical analysis scope is already running for ${scope.trackerKey}`,
        {
          trackerKey: scope.trackerKey,
          scopeId: scope.scopeId,
          existingSessionId: reservation.session_id,
        },
      );
    }
  }

  private async findCollisions(
    sql: string,
    params: readonly string[],
    type: AnalysisSessionScopeCollisionType,
  ): Promise<readonly AnalysisSessionScopeCollision[]> {
    const rows = await this.database.all<ScopeCollisionRow>(sql, params);

    return rows.map((row) => ({
      type,
      existingSessionId: row.session_id,
      existingStatus: row.status,
      existingStage: row.stage,
      existingCreatedAt: row.created_at,
      existingCompletedAt: row.completed_at,
    }));
  }

  private async clearTerminalReservations(): Promise<void> {
    await this.database.run(DELETE_TERMINAL_ACTIVE_SCOPE_RESERVATIONS_SQL);
  }

  private dedupeCollisions(
    collisions: readonly AnalysisSessionScopeCollision[],
  ): readonly AnalysisSessionScopeCollision[] {
    const deduped = new Map<string, AnalysisSessionScopeCollision>();

    for (const collision of collisions) {
      deduped.set(`${collision.type}:${collision.existingSessionId}`, collision);
    }

    return [...deduped.values()];
  }
}
