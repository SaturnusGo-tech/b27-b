import { Injectable } from "@nestjs/common";

import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import type { AnalysisContextCollection } from "../../../context/types/analysis-context-collection/analysis-context-collection.types";
import type { AnalysisStage } from "../../types/analysis-stage/analysis-stage";
import type {
  AnalysisFailure,
  AnalysisSessionRecord,
  AnalysisWarning,
  CreateAnalysisSessionInput,
} from "../../types/analysis-session/analysis-session.types";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import { AnalysisSessionsCreatorRepository } from "../analysis-sessions-creator/analysis-sessions-creator.repository";
import { AnalysisSessionsMutationsRepository } from "../analysis-sessions-mutations/analysis-sessions-mutations.repository";
import { AnalysisSessionsReaderRepository } from "../analysis-sessions-reader/analysis-sessions-reader.repository";

@Injectable()
export class AnalysisSessionsRepository {
  public constructor(
    private readonly creator: AnalysisSessionsCreatorRepository,
    private readonly reader: AnalysisSessionsReaderRepository,
    private readonly mutations: AnalysisSessionsMutationsRepository,
  ) {}

  create(
    sessionId: string,
    userId: string,
    input: CreateAnalysisSessionInput,
  ): Promise<AnalysisSessionRecord> {
    return this.creator.create(sessionId, userId, input);
  }

  findBySessionId(sessionId: string): Promise<AnalysisSessionRecord | null> {
    return this.reader.findBySessionId(sessionId);
  }

  findOwnedBySessionId(
    sessionId: string,
    userId: string,
  ): Promise<AnalysisSessionRecord | null> {
    return this.reader.findOwnedBySessionId(sessionId, userId);
  }

  findByIdempotencyKey(
    key: string,
    userId: string,
  ): Promise<AnalysisSessionRecord | null> {
    return this.reader.findByIdempotencyKey(key, userId);
  }

  deleteCreatedSession(sessionId: string): Promise<void> {
    return this.mutations.deleteCreatedSession(sessionId);
  }

  moveToStage(
    sessionId: string,
    status: AnalysisSessionStatus,
    stage: AnalysisStage,
  ): Promise<void> {
    return this.mutations.moveToStage(sessionId, status, stage);
  }

  storeSourceContext(
    sessionId: string,
    context: AnalysisContextCollection,
    warnings: readonly AnalysisWarning[],
  ): Promise<void> {
    return this.mutations.storeSourceContext(sessionId, context, warnings);
  }

  complete(
    sessionId: string,
    status:
      | AnalysisSessionStatus.Completed
      | AnalysisSessionStatus.CompletedWithWarnings,
    result: AnalysisResultArtifact,
    warnings: readonly AnalysisWarning[],
  ): Promise<void> {
    return this.mutations.complete(sessionId, status, result, warnings);
  }

  fail(sessionId: string, failure: AnalysisFailure): Promise<void> {
    return this.mutations.fail(sessionId, failure);
  }

  cancel(sessionId: string, failure: AnalysisFailure): Promise<boolean> {
    return this.mutations.cancel(sessionId, failure);
  }

  prepareForRetry(sessionId: string): Promise<void> {
    return this.mutations.prepareForRetry(sessionId);
  }
}
