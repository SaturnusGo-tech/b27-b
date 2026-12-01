import { Injectable } from "@nestjs/common";

import { PostgresDatabaseService } from "../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { ResourceNotFoundError } from "../../shared/errors/exceptions/not-found/not-found.error";
import { StateConflictError } from "../../shared/errors/exceptions/conflict/conflict.error";

type ExportKind = "document" | "test_cases" | "issue";
export type WorkspaceExport = {
  id: string;
  kind: ExportKind;
  resource_key: string;
  title: string;
  payload: Record<string, unknown>;
};
const columns = "id::text, kind, resource_key, title, payload";

@Injectable()
export class WorkspaceExportsService {
  constructor(private readonly db: PostgresDatabaseService) {}

  async owner(sessionId: string): Promise<string> {
    const session = await this.db.get<{ user_id: string }>(
      "SELECT user_id FROM analysis_sessions WHERE session_id = $1", [sessionId],
    );
    if (!session) throw new ResourceNotFoundError("Analysis session");
    return session.user_id;
  }

  async get(id: string, userId: string): Promise<WorkspaceExport> {
    if (!/^[1-9]\d{0,18}$/.test(id)) throw new ResourceNotFoundError("Workspace export");
    const row = await this.db.get<WorkspaceExport>(
      `SELECT ${columns} FROM workspace_exports WHERE id::text = $1 AND owner_id = $2`, [id, userId],
    );
    if (!row) throw new ResourceNotFoundError("Workspace export");
    return row;
  }

  async forSession(userId: string, sessionId: string) {
    const rows = await this.db.all<Pick<WorkspaceExport, "id" | "title" | "kind">>(
      `SELECT id::text, title, kind FROM workspace_exports WHERE owner_id = $1 AND payload->>'sessionId' = $2 ORDER BY id`,
      [userId, sessionId],
    );
    return rows.map(row => ({
      id: row.id, title: row.title, kind: row.kind,
      url: row.kind === "issue" ? `/api/workspace/issues/SOVAOUT-${row.id}` : `/api/workspace/exports/${row.id}`,
    }));
  }

  find(userId: string, kind: ExportKind, key: string) {
    return this.db.get<WorkspaceExport>(
      `SELECT ${columns} FROM workspace_exports WHERE owner_id = $1 AND kind = $2 AND resource_key = $3`,
      [userId, kind, key],
    );
  }

  async save(userId: string, kind: ExportKind, key: string, title: string, payload: unknown, createOnly = false) {
    const conflict = createOnly ? "DO NOTHING" : "DO UPDATE SET title = excluded.title, payload = excluded.payload, updated_at = now()";
    const row = await this.db.get<WorkspaceExport>(
      `INSERT INTO workspace_exports (owner_id, kind, resource_key, title, payload)
       VALUES ($1, $2, $3, $4, $5::jsonb) ON CONFLICT (owner_id, kind, resource_key) ${conflict}
       RETURNING ${columns}`, [userId, kind, key, title, JSON.stringify(payload)],
    );
    if (!row) throw new StateConflictError("WORKSPACE_EXPORT_EXISTS", "The workspace export already exists");
    return row;
  }
}
