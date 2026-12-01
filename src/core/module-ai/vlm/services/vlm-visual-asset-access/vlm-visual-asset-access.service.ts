import { Injectable } from "@nestjs/common";

import { ResourceNotFoundError } from "../../../../../shared/errors/exceptions/not-found/not-found.error";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";

type SessionOwnerRow = Readonly<{
  exists: boolean;
}>;

const SELECT_OWNED_SESSION_SQL = `SELECT TRUE AS exists
FROM analysis_sessions
WHERE session_id = $1::uuid AND user_id = $2
LIMIT 1`;

@Injectable()
export class VlmVisualAssetAccessService {
  public constructor(private readonly database: PostgresDatabaseService) {}

  async assertCanRead(sessionId: string, userId: string): Promise<void> {
    const row = await this.database.get<SessionOwnerRow>(
      SELECT_OWNED_SESSION_SQL,
      [sessionId, userId],
    );

    if (!row?.exists) {
      throw new ResourceNotFoundError("VLM visual asset");
    }
  }
}
