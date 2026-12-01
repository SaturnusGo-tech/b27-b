import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { PostgresDatabaseService } from "../../../../../shared/persistence/postgres/services/postgres-database/postgres-database.service";
import { AnalysisJobEnqueueService } from "../../../execution/services/analysis-job-enqueue/analysis-job-enqueue.service";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import type {
  AnalysisScopeFingerprint,
} from "../../types/analysis-scope-fingerprint/analysis-scope-fingerprint.types";
import type {
  AnalysisSessionRecord,
  CreateAnalysisSessionInput,
} from "../../types/analysis-session/analysis-session.types";
import type { CreateAnalysisSessionDto } from "../../dto/create-analysis-session/create-analysis-session.dto";
import { AnalysisScopeRunsRepository } from "../../repositories/analysis-scope-runs/analysis-scope-runs.repository";
import { AnalysisSessionsRepository } from "../../repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisScopeFingerprintService } from "../analysis-scope-fingerprint/analysis-scope-fingerprint.service";
import { AnalysisScopePreparationService } from "../analysis-scope-preparation/analysis-scope-preparation.service";
import { AnalysisSessionDisplayNameService } from "../analysis-session-display-name/analysis-session-display-name.service";
import { AnalysisSessionRequestFactoryService } from "../analysis-session-request-factory/analysis-session-request-factory.service";

@Injectable()
export class AnalysisSessionCreateService {
  public constructor(
    private readonly requests: AnalysisSessionRequestFactoryService,
    private readonly scopePreparation: AnalysisScopePreparationService,
    private readonly scopeFingerprints: AnalysisScopeFingerprintService,
    private readonly scopeRuns: AnalysisScopeRunsRepository,
    private readonly displayNames: AnalysisSessionDisplayNameService,
    private readonly repository: AnalysisSessionsRepository,
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
    private readonly jobs: AnalysisJobEnqueueService,
    private readonly database: PostgresDatabaseService,
    private readonly metrics: AppMetricsService,
  ) {}

  async create(
    dto: CreateAnalysisSessionDto,
    userId: string,
  ): Promise<AnalysisSessionRecord> {
    return this.createFromInput(this.requests.create(dto), userId);
  }

  async createFromInput(
    input: CreateAnalysisSessionInput,
    userId: string,
  ): Promise<AnalysisSessionRecord> {
    const plans = this.scopePreparation.prepare(input);
    const fingerprints = this.scopeFingerprints.createAll(input, plans);
    const normalizedInput = await this.withDefaultDisplayName(input, fingerprints);
    const existing = normalizedInput.idempotencyKey
      ? await this.repository.findByIdempotencyKey(normalizedInput.idempotencyKey, userId)
      : null;

    if (existing) {
      this.assertSameRequest(existing.request, normalizedInput);
      return existing;
    }

    const sessionId = randomUUID();

    const result = await this.database.transaction(async () => {
      const session = await this.repository.create(sessionId, userId, normalizedInput);
      if (session.sessionId !== sessionId) {
        this.assertSameRequest(session.request, normalizedInput);
        return { session, created: false } as const;
      }

      await this.scopeRuns.registerCreatedSessionScopes(sessionId, fingerprints);
      await this.jobs.enqueue(sessionId);
      await this.publisher.publish(sessionId, this.events.sessionCreated());
      return { session, created: true } as const;
    });

    if (result.created) {
      this.metrics.createdAnalysis();
    }

    return result.session;
  }

  private async withDefaultDisplayName(
    input: CreateAnalysisSessionInput,
    fingerprints: readonly AnalysisScopeFingerprint[],
  ): Promise<CreateAnalysisSessionInput> {
    const trackerKey = fingerprints[0]?.trackerKey ?? input.trackerReferences[0]?.reference ?? null;
    const runCountsByTrackerKey = await this.scopeRuns.countRunsByTrackerKeys(
      trackerKey ? [trackerKey] : [],
    );

    return {
      ...input,
      displayName: this.displayNames.fromRunCount(
        trackerKey,
        runCountsByTrackerKey.get(trackerKey ?? "") ?? 0,
      ),
    };
  }

  private assertSameRequest(
    existing: CreateAnalysisSessionInput,
    incoming: CreateAnalysisSessionInput,
  ): void {
    if (
      JSON.stringify(this.withoutGeneratedDisplayName(existing)) !==
      JSON.stringify(this.withoutGeneratedDisplayName(incoming))
    ) {
      throw new StateConflictError(
        "ANALYSIS_IDEMPOTENCY_KEY_REUSED",
        "Idempotency key was already used with another analysis request",
      );
    }
  }

  private withoutGeneratedDisplayName(
    input: CreateAnalysisSessionInput,
  ): CreateAnalysisSessionInput {
    return {
      ...input,
      displayName: null,
    };
  }
}
