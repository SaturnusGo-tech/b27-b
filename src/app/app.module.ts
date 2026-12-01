import { Module } from "@nestjs/common";

import { AiAnalysisModule } from "../core/module-ai/analysis/ai-analysis.module";
import { AnalysisContextModule } from "../core/module-ai/context/analysis-context.module";
import { AnalysisExecutionModule } from "../core/module-ai/execution/analysis-execution.module";
import { AnalysisHistoryModule } from "../core/module-ai/history/analysis-history.module";
import { AnalysisReviewFeedbackModule } from "../core/module-ai/review-feedback/analysis-review-feedback.module";
import { AnalysisRemoteRunsModule } from "../core/module-ai/remote-runs/analysis-remote-runs.module";
import { AnalysisSessionsModule } from "../core/module-ai/sessions/analysis-sessions.module";
import { DocumentationAcquisitionModule } from "../sub-modules/documentation/acquisition/documentation-acquisition.module";
import { WorkspaceModule } from "../sub-modules/workspace/workspace.module";
import { ProgressEventsModule } from "../sub-modules/progress/events/progress-events.module";
import { SourceReferencesModule } from "../sub-modules/sources/references/source-references.module";
import { TestCasesEditingModule } from "../core/module-test-management/test-cases-editing/test-cases-editing.module";
import { TmsBoundaryModule } from "../core/module-test-management/tms-boundary/tms-boundary.module";
import { TrackerAcquisitionModule } from "../core/module-tracker/acquisition/tracker-acquisition.module";
import { TrackerAnalysisTasksModule } from "../core/module-tracker/analysis-tasks/tracker-analysis-tasks.module";
import { AppConfigModule } from "../shared/config/app-config.module";
import { AppErrorsModule } from "../shared/errors/app-errors.module";
import { UserIdentityModule } from "../shared/identity/user-identity.module";
import { ObservabilityModule } from "../shared/observability/observability.module";
import { PostgresPersistenceModule } from "../shared/persistence/postgres-persistence.module";

@Module({
  imports: [
    AppConfigModule,
    ObservabilityModule,
    AppErrorsModule,
    UserIdentityModule,
    PostgresPersistenceModule,
    ProgressEventsModule,
    SourceReferencesModule,
    TrackerAcquisitionModule,
    TrackerAnalysisTasksModule,
    DocumentationAcquisitionModule,
    WorkspaceModule,
    AnalysisContextModule,
    AiAnalysisModule,
    TestCasesEditingModule,
    TmsBoundaryModule,
    AnalysisExecutionModule,
    AnalysisSessionsModule,
    AnalysisReviewFeedbackModule,
    AnalysisRemoteRunsModule,
    AnalysisHistoryModule,
  ],
})
export class AppModule {}
