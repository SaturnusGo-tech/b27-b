import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AnalysisJobsRepository } from "../../repositories/analysis-jobs/analysis-jobs.repository";

@Injectable()
export class AnalysisJobEnqueueService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly jobs: AnalysisJobsRepository,
  ) {}

  async enqueue(sessionId: string): Promise<void> {
    await this.jobs.enqueue(
      randomUUID(),
      sessionId,
      this.config.analysisExecution.maxAttempts,
    );
  }
}
