import {
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { hostname } from "node:os";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisJobsRepository } from "../../repositories/analysis-jobs/analysis-jobs.repository";
import { AnalysisJobProcessorService } from "../analysis-job-processor/analysis-job-processor.service";
import { AnalysisJobRecoveryService } from "../analysis-job-recovery/analysis-job-recovery.service";

@Injectable()
export class AnalysisJobWorkerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly workerId = `${hostname()}:${process.pid}:${randomUUID()}`;
  private readonly inFlight = new Set<Promise<void>>();
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private destroyed = false;
  private lastRecoveryAt = 0;

  public constructor(
    private readonly config: AppConfigService,
    private readonly jobs: AnalysisJobsRepository,
    private readonly processor: AnalysisJobProcessorService,
    private readonly recovery: AnalysisJobRecoveryService,
    private readonly metrics: AppMetricsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.analysisExecution.workerEnabled) {
      this.logger.info("Analysis worker contour is disabled for this process");
      return;
    }

    await this.recovery.recoverStaleJobs(this.workerId);
    await this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.config.analysisExecution.pollIntervalMs);
    this.timer.unref?.();

    this.logger.info("Analysis worker contour started", {
      workerId: this.workerId,
      concurrency: this.config.analysisExecution.concurrency,
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await Promise.allSettled([...this.inFlight]);
  }

  private async tick(): Promise<void> {
    if (
      this.destroyed ||
      this.ticking ||
      !this.config.analysisExecution.workerEnabled
    ) {
      return;
    }

    this.ticking = true;
    try {
      await this.refreshRecoveryIfNeeded();
      await this.refreshQueueMetrics();
      await this.fillExecutionSlots();
    } catch (error) {
      this.logger.error("Analysis worker tick failed", {
        workerId: this.workerId,
        error: String(error),
      });
    } finally {
      this.ticking = false;
    }
  }

  private async refreshRecoveryIfNeeded(): Promise<void> {
    const now = Date.now();
    const recoveryInterval = Math.max(
      this.config.analysisExecution.pollIntervalMs,
      this.config.analysisExecution.heartbeatIntervalMs,
    );
    if (now - this.lastRecoveryAt < recoveryInterval) {
      return;
    }

    const recovered = await this.recovery.recoverStaleJobs(this.workerId);
    this.lastRecoveryAt = now;
    if (recovered > 0) {
      this.logger.warn("Recovered stale analysis jobs", {
        workerId: this.workerId,
        recovered,
      });
    }
  }

  private async refreshQueueMetrics(): Promise<void> {
    const depth = await this.jobs.queueDepth();
    this.metrics.setQueueDepth("queued", depth.queued);
    this.metrics.setQueueDepth("running", depth.running);
  }

  private async fillExecutionSlots(): Promise<void> {
    while (
      !this.destroyed &&
      this.inFlight.size < this.config.analysisExecution.concurrency
    ) {
      const job = await this.jobs.claimNext(
        this.workerId,
        this.config.analysisExecution.leaseMs,
      );
      if (!job) {
        return;
      }

      const task = this.processor
        .process(job)
        .catch((error: unknown) => {
          this.logger.error("Unhandled analysis job processor failure", {
            workerId: this.workerId,
            jobId: job.jobId,
            sessionId: job.sessionId,
            error: String(error),
          });
        })
        .finally(() => {
          this.inFlight.delete(task);
        });
      this.inFlight.add(task);
    }
  }
}
