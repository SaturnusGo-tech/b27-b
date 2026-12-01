import { Injectable } from "@nestjs/common";

import { ResourceNotFoundError } from "../../../../../shared/errors/exceptions/not-found/not-found.error";
import type { AnalysisSessionRecord } from "../../types/analysis-session/analysis-session.types";
import { AnalysisSessionsRepository } from "../../repositories/analysis-sessions/analysis-sessions.repository";

@Injectable()
export class AnalysisSessionReadService {
  public constructor(private readonly repository: AnalysisSessionsRepository) {}

  async get(
    sessionId: string,
    userId: string,
  ): Promise<AnalysisSessionRecord> {
    const session = await this.repository.findOwnedBySessionId(sessionId, userId);
    if (!session) {
      throw new ResourceNotFoundError("Analysis session");
    }
    return session;
  }
}
