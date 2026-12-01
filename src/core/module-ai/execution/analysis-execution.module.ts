import { forwardRef, Module } from "@nestjs/common";

import { AiDiagnosticsModule } from "../diagnostics/ai-diagnostics.module";
import { AnalysisSessionsModule } from "../sessions/analysis-sessions.module";
import { ProgressEventsModule } from "../../../sub-modules/progress/events/progress-events.module";
import { TrackerAnalysisTasksModule } from "../../module-tracker/analysis-tasks/tracker-analysis-tasks.module";
import { PostgresPersistenceModule } from "../../../shared/persistence/postgres-persistence.module";
import { AnalysisJobsRepository } from "./repositories/analysis-jobs/analysis-jobs.repository";
import { AnalysisJobEnqueueService } from "./services/analysis-job-enqueue/analysis-job-enqueue.service";
import { AnalysisJobFailureService } from "./services/analysis-job-failure/analysis-job-failure.service";
import { AnalysisJobProcessorService } from "./services/analysis-job-processor/analysis-job-processor.service";
import { AnalysisJobRecoveryService } from "./services/analysis-job-recovery/analysis-job-recovery.service";
import { AnalysisJobRetryPolicyService } from "./services/analysis-job-retry-policy/analysis-job-retry-policy.service";
import { AnalysisJobWorkerService } from "./services/analysis-job-worker/analysis-job-worker.service";

@Module({
  imports: [
    PostgresPersistenceModule,
    AiDiagnosticsModule,
    ProgressEventsModule,
    TrackerAnalysisTasksModule,
    forwardRef(() => AnalysisSessionsModule),
  ],
  providers: [
    AnalysisJobsRepository,
    AnalysisJobEnqueueService,
    AnalysisJobRetryPolicyService,
    AnalysisJobFailureService,
    AnalysisJobProcessorService,
    AnalysisJobRecoveryService,
    AnalysisJobWorkerService,
  ],
  exports: [AnalysisJobEnqueueService, AnalysisJobsRepository],
})
export class AnalysisExecutionModule {}
