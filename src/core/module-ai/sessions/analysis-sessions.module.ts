import { forwardRef, Module } from "@nestjs/common";

import { AnalysisExecutionModule } from "../execution/analysis-execution.module";
import { AnalysisAgentModule } from "../agent/analysis-agent.module";
import { AnalysisDocumentationModule } from "../documentation/analysis-documentation.module";
import { AiAnalysisModule } from "../analysis/ai-analysis.module";
import { AiDiagnosticsModule } from "../diagnostics/ai-diagnostics.module";
import { AnalysisContextModule } from "../context/analysis-context.module";
import { AnalysisTemplatesModule } from "../templates/analysis-templates.module";
import { VlmBoundaryModule } from "../vlm/vlm-boundary.module";
import { DocumentationAcquisitionModule } from "../../../sub-modules/documentation/acquisition/documentation-acquisition.module";
import { ProgressEventsModule } from "../../../sub-modules/progress/events/progress-events.module";
import { SourceReferencesModule } from "../../../sub-modules/sources/references/source-references.module";
import { TestCasesEditingModule } from "../../module-test-management/test-cases-editing/test-cases-editing.module";
import { TmsBoundaryModule } from "../../module-test-management/tms-boundary/tms-boundary.module";
import { TrackerAcquisitionModule } from "../../module-tracker/acquisition/tracker-acquisition.module";
import { TrackerAnalysisTasksModule } from "../../module-tracker/analysis-tasks/tracker-analysis-tasks.module";
import { PostgresPersistenceModule } from "../../../shared/persistence/postgres-persistence.module";
import { AnalysisVisualTraceController } from "./controllers/analysis-visual-trace/analysis-visual-trace.controller";
import { AnalysisSessionsController } from "./controllers/analysis-sessions/analysis-sessions.controller";
import { AnalysisScopeCheckpointsRepository } from "./repositories/analysis-scope-checkpoints/analysis-scope-checkpoints.repository";
import { AnalysisScopeRunsRepository } from "./repositories/analysis-scope-runs/analysis-scope-runs.repository";
import { AnalysisSessionsRepository } from "./repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisSessionsCreatorRepository } from "./repositories/analysis-sessions-creator/analysis-sessions-creator.repository";
import { AnalysisSessionsMutationsRepository } from "./repositories/analysis-sessions-mutations/analysis-sessions-mutations.repository";
import { AnalysisSessionsReaderRepository } from "./repositories/analysis-sessions-reader/analysis-sessions-reader.repository";
import { AnalysisModeNormalizerService } from "./services/analysis-mode-normalizer/analysis-mode-normalizer.service";
import { AnalysisResultComposerService } from "./services/analysis-result-composer/analysis-result-composer.service";
import { AnalysisScopeExecutorService } from "./services/analysis-scope-executor/analysis-scope-executor.service";
import { AnalysisAgentBrowserSessionService } from "./services/analysis-agent-browser-session/analysis-agent-browser-session.service";
import { AnalysisBrowserLauncherService } from "./services/analysis-browser-launcher/analysis-browser-launcher.service";
import { AnalysisScopeAcquisitionService } from "./services/analysis-scope-acquisition/analysis-scope-acquisition.service";
import { AnalysisScopeAgentExecutorService } from "./services/analysis-scope-agent-executor/analysis-scope-agent-executor.service";
import { AnalysisScopeArtifactGenerationService } from "./services/analysis-scope-artifact-generation/analysis-scope-artifact-generation.service";
import { AnalysisScopeSourceProgressService } from "./services/analysis-scope-source-progress/analysis-scope-source-progress.service";
import { AnalysisScopeFingerprintService } from "./services/analysis-scope-fingerprint/analysis-scope-fingerprint.service";
import { AnalysisScopePlannerService } from "./services/analysis-scope-planner/analysis-scope-planner.service";
import { AnalysisScopePreparationService } from "./services/analysis-scope-preparation/analysis-scope-preparation.service";
import { AnalysisPipelineDraftService } from "./services/analysis-pipeline-draft/analysis-pipeline-draft.service";
import { AnalysisPipelineDraftGraphBuilderService } from "./services/analysis-pipeline-draft/graph/analysis-pipeline-draft-graph-builder.service";
import { AnalysisPipelineDraftLayoutLanesService } from "./services/analysis-pipeline-draft/layout/lanes/analysis-pipeline-draft-layout-lanes.service";
import { AnalysisPipelineDraftLayoutPlannerService } from "./services/analysis-pipeline-draft/layout/analysis-pipeline-draft-layout-planner.service";
import { AnalysisPipelineDraftLayoutRelationsService } from "./services/analysis-pipeline-draft/layout/relations/analysis-pipeline-draft-layout-relations.service";
import { AnalysisPipelineDraftChunkNodesService } from "./services/analysis-pipeline-draft/output-nodes/chunks/analysis-pipeline-draft-chunk-nodes.service";
import { AnalysisPipelineDraftOutputNodesService } from "./services/analysis-pipeline-draft/output-nodes/analysis-pipeline-draft-output-nodes.service";
import { AnalysisPipelineDraftSourceNodesService } from "./services/analysis-pipeline-draft/source-nodes/analysis-pipeline-draft-source-nodes.service";
import { AnalysisPipelineDraftTaskNodesService } from "./services/analysis-pipeline-draft/task-nodes/analysis-pipeline-draft-task-nodes.service";
import { AnalysisPipelineDraftToolNodesService } from "./services/analysis-pipeline-draft/tool-nodes/analysis-pipeline-draft-tool-nodes.service";
import { AnalysisPipelineDraftToolStatsService } from "./services/analysis-pipeline-draft/tool-nodes/stats/analysis-pipeline-draft-tool-stats.service";
import { AnalysisSessionCreateService } from "./services/analysis-session-create/analysis-session-create.service";
import { AnalysisSessionCancelService } from "./services/analysis-session-cancel/analysis-session-cancel.service";
import { AnalysisSessionPipelineService } from "./services/analysis-session-pipeline/analysis-session-pipeline.service";
import { AnalysisSessionPublicationWarningsService } from "./services/analysis-session-publication-warnings/analysis-session-publication-warnings.service";
import { AnalysisSessionArtifactMetricsService } from "./services/analysis-session-artifact-metrics/analysis-session-artifact-metrics.service";
import { AnalysisSessionWarningComposerService } from "./services/analysis-session-warning-composer/analysis-session-warning-composer.service";
import { AnalysisSessionPreflightService } from "./services/analysis-session-preflight/analysis-session-preflight.service";
import { AnalysisSessionDisplayNameService } from "./services/analysis-session-display-name/analysis-session-display-name.service";
import { AnalysisWikiTitleSuggestionService } from "./services/analysis-wiki-title-suggestion/analysis-wiki-title-suggestion.service";
import { AnalysisSessionReadService } from "./services/analysis-session-read/analysis-session-read.service";
import { AnalysisSessionRecordMapperService } from "./services/analysis-session-record-mapper/analysis-session-record-mapper.service";
import { AnalysisSessionRequestFactoryService } from "./services/analysis-session-request-factory/analysis-session-request-factory.service";
import { AnalysisSessionRetryService } from "./services/analysis-session-retry/analysis-session-retry.service";
import { AnalysisSessionResultService } from "./services/analysis-session-result/analysis-session-result.service";
import { AnalysisSessionWorkflowService } from "./services/analysis-session-workflow/analysis-session-workflow.service";
import { AnalysisReviewReportService } from "./services/analysis-review-report/analysis-review-report.service";
import { AnalysisVisualTraceService } from "./services/analysis-visual-trace/analysis-visual-trace.service";
import { AnalysisVisualTraceTargetResolverService } from "./services/analysis-visual-trace-target-resolver/analysis-visual-trace-target-resolver.service";
import { AnalysisVisualTraceStreamService } from "./services/analysis-visual-trace-stream/analysis-visual-trace-stream.service";

@Module({
  imports: [
    AiAnalysisModule,
    AiDiagnosticsModule,
    AnalysisAgentModule,
    AnalysisDocumentationModule,
    AnalysisContextModule,
    AnalysisTemplatesModule,
    VlmBoundaryModule,
    DocumentationAcquisitionModule,
    ProgressEventsModule,
    SourceReferencesModule,
    TestCasesEditingModule,
    TmsBoundaryModule,
    TrackerAcquisitionModule,
    TrackerAnalysisTasksModule,
    PostgresPersistenceModule,
    forwardRef(() => AnalysisExecutionModule),
  ],
  controllers: [AnalysisSessionsController, AnalysisVisualTraceController],
  providers: [
    AnalysisScopeCheckpointsRepository,
    AnalysisScopeRunsRepository,
    AnalysisSessionsReaderRepository,
    AnalysisSessionsCreatorRepository,
    AnalysisSessionsMutationsRepository,
    AnalysisSessionsRepository,
    AnalysisModeNormalizerService,
    AnalysisScopeFingerprintService,
    AnalysisScopePreparationService,
    AnalysisSessionCreateService,
    AnalysisSessionCancelService,
    AnalysisSessionDisplayNameService,
    AnalysisWikiTitleSuggestionService,
    AnalysisSessionPreflightService,
    AnalysisSessionRequestFactoryService,
    AnalysisSessionArtifactMetricsService,
    AnalysisSessionWarningComposerService,
    AnalysisSessionPublicationWarningsService,
    AnalysisSessionPipelineService,
    AnalysisResultComposerService,
    AnalysisScopeSourceProgressService,
    AnalysisBrowserLauncherService,
    AnalysisAgentBrowserSessionService,
    AnalysisScopeAcquisitionService,
    AnalysisScopeAgentExecutorService,
    AnalysisScopeArtifactGenerationService,
    AnalysisScopeExecutorService,
    AnalysisScopePlannerService,
    AnalysisPipelineDraftService,
    AnalysisPipelineDraftGraphBuilderService,
    AnalysisPipelineDraftLayoutLanesService,
    AnalysisPipelineDraftLayoutPlannerService,
    AnalysisPipelineDraftLayoutRelationsService,
    AnalysisPipelineDraftChunkNodesService,
    AnalysisPipelineDraftOutputNodesService,
    AnalysisPipelineDraftSourceNodesService,
    AnalysisPipelineDraftTaskNodesService,
    AnalysisPipelineDraftToolNodesService,
    AnalysisPipelineDraftToolStatsService,
    AnalysisSessionReadService,
    AnalysisSessionRecordMapperService,
    AnalysisSessionRetryService,
    AnalysisSessionResultService,
    AnalysisSessionWorkflowService,
    AnalysisReviewReportService,
    AnalysisVisualTraceTargetResolverService,
    AnalysisVisualTraceService,
    AnalysisVisualTraceStreamService,
  ],
  exports: [
    AnalysisScopeCheckpointsRepository,
    AnalysisScopeRunsRepository,
    AnalysisScopePreparationService,
    AnalysisSessionsRepository,
    AnalysisSessionCreateService,
    AnalysisSessionPipelineService,
    AnalysisSessionReadService,
  ],
})
export class AnalysisSessionsModule {}
