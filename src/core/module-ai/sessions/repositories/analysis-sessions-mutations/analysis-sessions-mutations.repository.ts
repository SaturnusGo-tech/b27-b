import { Injectable } from "@nestjs/common";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import type { AnalysisContextCollection } from "../../../context/types/analysis-context-collection/analysis-context-collection.types";
import {
  CANCEL_ANALYSIS_SESSION_SQL,
  COMPLETE_ANALYSIS_SESSION_SQL,
  DELETE_CREATED_ANALYSIS_SESSION_SQL,
  FAIL_ANALYSIS_SESSION_SQL,
  PREPARE_ANALYSIS_SESSION_RETRY_SQL,
  UPDATE_ANALYSIS_SESSION_SOURCE_CONTEXT_SQL,
  UPDATE_ANALYSIS_SESSION_STAGE_SQL,
} from "../../sql/analysis-sessions/analysis-sessions.sql";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import type {
  AnalysisFailure,
  AnalysisWarning,
} from "../../types/analysis-session/analysis-session.types";
import type { AnalysisStage } from "../../types/analysis-stage/analysis-stage";

@Injectable()
export class AnalysisSessionsMutationsRepository {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async deleteCreatedSession(sessionId: string): Promise<void> {
    await this.database.run(DELETE_CREATED_ANALYSIS_SESSION_SQL, [
      sessionId,
      AnalysisSessionStatus.Created,
    ]);
  }

  async moveToStage(
    sessionId: string,
    status: AnalysisSessionStatus,
    stage: AnalysisStage,
  ): Promise<void> {
    const changed = await this.database.run(UPDATE_ANALYSIS_SESSION_STAGE_SQL, [
      status,
      stage,
      new Date().toISOString(),
      sessionId,
    ]);
    this.assertActiveMutation(changed, sessionId);
  }

  async storeSourceContext(
    sessionId: string,
    context: AnalysisContextCollection,
    warnings: readonly AnalysisWarning[],
  ): Promise<void> {
    const changed = await this.database.run(
      UPDATE_ANALYSIS_SESSION_SOURCE_CONTEXT_SQL,
      [
        JSON.stringify(context),
        JSON.stringify(warnings),
        new Date().toISOString(),
        sessionId,
      ],
    );
    this.assertActiveMutation(changed, sessionId);
  }

  async complete(
    sessionId: string,
    status:
      | AnalysisSessionStatus.Completed
      | AnalysisSessionStatus.CompletedWithWarnings,
    result: AnalysisResultArtifact,
    warnings: readonly AnalysisWarning[],
  ): Promise<void> {
    const timestamp = new Date().toISOString();
    const changed = await this.database.run(COMPLETE_ANALYSIS_SESSION_SQL, [
      status,
      "finished",
      JSON.stringify(result),
      JSON.stringify(warnings),
      timestamp,
      timestamp,
      sessionId,
    ]);
    this.assertActiveMutation(changed, sessionId);
  }

  async fail(sessionId: string, failure: AnalysisFailure): Promise<void> {
    const timestamp = new Date().toISOString();
    const changed = await this.database.run(FAIL_ANALYSIS_SESSION_SQL, [
      AnalysisSessionStatus.Failed,
      "finished",
      JSON.stringify(failure),
      timestamp,
      timestamp,
      sessionId,
    ]);
    this.assertActiveMutation(changed, sessionId);
  }

  async cancel(sessionId: string, failure: AnalysisFailure): Promise<boolean> {
    const timestamp = new Date().toISOString();
    const changed = await this.database.run(CANCEL_ANALYSIS_SESSION_SQL, [
      sessionId,
      JSON.stringify(failure),
      timestamp,
    ]);
    return changed === 1;
  }

  async prepareForRetry(sessionId: string): Promise<void> {
    const changed = await this.database.run(PREPARE_ANALYSIS_SESSION_RETRY_SQL, [
      sessionId,
      new Date().toISOString(),
    ]);
    this.assertActiveMutation(changed, sessionId);
  }

  private assertActiveMutation(changed: number, sessionId: string): void {
    if (changed === 1) {
      return;
    }

    throw new StateConflictError(
      "ANALYSIS_SESSION_NOT_ACTIVE",
      "Analysis session is no longer active",
      { sessionId },
    );
  }
}
