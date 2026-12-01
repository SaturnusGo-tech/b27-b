import { Injectable } from "@nestjs/common";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import type { GeneratedTestCase } from "../../../../module-ai/analysis/types/test-cases/test-cases.types";
import {
  INSERT_EDITABLE_TEST_CASES_SQL,
  SELECT_OWNED_EDITABLE_TEST_CASES_FOR_UPDATE_SQL,
  SELECT_OWNED_EDITABLE_TEST_CASES_SQL,
  UPDATE_EDITABLE_TEST_CASES_SQL,
} from "../../sql/editable-test-cases/editable-test-cases.sql";
import type { EditableTestCasesRow } from "../../types/database/editable-test-cases-row.types";
import type { EditableTestCasesSnapshot } from "../../types/editable-test-cases/editable-test-cases.types";

@Injectable()
export class EditableTestCasesRepository {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async seedGeneratedCases(
    sessionId: string,
    cases: readonly GeneratedTestCase[],
  ): Promise<void> {
    const timestamp = new Date().toISOString();
    await this.database.run(INSERT_EDITABLE_TEST_CASES_SQL, [
      sessionId,
      JSON.stringify(cases),
      timestamp,
      timestamp,
    ]);
  }

  async findBySessionId(
    sessionId: string,
    userId: string,
  ): Promise<EditableTestCasesSnapshot | null> {
    const row = await this.database.get<EditableTestCasesRow>(
      SELECT_OWNED_EDITABLE_TEST_CASES_SQL,
      [sessionId, userId],
    );

    return row ? this.mapRow(row) : null;
  }

  async replaceCases(
    sessionId: string,
    userId: string,
    expectedRevision: number,
    cases: readonly GeneratedTestCase[],
  ): Promise<EditableTestCasesSnapshot> {
    return this.database.transaction(async () => {
      const current = await this.findOwnedForUpdate(sessionId, userId);

      if (!current) {
        throw new StateConflictError(
          "TEST_CASES_NOT_AVAILABLE",
          "Editable test cases are not available for this session",
        );
      }

      if (current.revision !== expectedRevision) {
        throw new StateConflictError(
          "TEST_CASES_REVISION_CONFLICT",
          "Test cases revision is stale",
          { currentRevision: current.revision },
        );
      }

      const nextRevision = current.revision + 1;
      const timestamp = new Date().toISOString();
      const changed = await this.database.run(UPDATE_EDITABLE_TEST_CASES_SQL, [
        nextRevision,
        JSON.stringify(cases),
        timestamp,
        sessionId,
        expectedRevision,
      ]);

      if (changed !== 1) {
        throw new StateConflictError(
          "TEST_CASES_REVISION_CONFLICT",
          "Test cases revision is stale",
          { currentRevision: current.revision },
        );
      }

      return {
        ...current,
        revision: nextRevision,
        cases,
        updatedAt: timestamp,
      };
    });
  }

  private async findOwnedForUpdate(
    sessionId: string,
    userId: string,
  ): Promise<EditableTestCasesSnapshot | null> {
    const row = await this.database.get<EditableTestCasesRow>(
      SELECT_OWNED_EDITABLE_TEST_CASES_FOR_UPDATE_SQL,
      [sessionId, userId],
    );

    return row ? this.mapRow(row) : null;
  }

  private mapRow(row: EditableTestCasesRow): EditableTestCasesSnapshot {
    return {
      sessionId: row.session_id,
      revision: row.revision,
      cases: JSON.parse(row.cases_json) as GeneratedTestCase[],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
