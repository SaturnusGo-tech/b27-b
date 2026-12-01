import { Module } from "@nestjs/common";

import { AnalysisAgentModule } from "../../module-ai/agent/analysis-agent.module";
import { TmsBoundaryModule } from "../../module-test-management/tms-boundary/tms-boundary.module";
import { PostgresPersistenceModule } from "../../../shared/persistence/postgres-persistence.module";
import { TrackerAnalysisResultCommentFactoryService } from "./services/tracker-analysis-result-comment-factory/tracker-analysis-result-comment-factory.service";
import { TrackerAnalysisResultPublicationService } from "./services/tracker-analysis-result-publication/tracker-analysis-result-publication.service";
import { TrackerAnalysisReviewMarkdownService } from "./services/tracker-analysis-review-markdown/tracker-analysis-review-markdown.service";
import { TrackerAnalysisTaskDraftFactoryService } from "./services/tracker-analysis-task-draft-factory/tracker-analysis-task-draft-factory.service";
import { TrackerAnalysisTaskPublicationService } from "./services/tracker-analysis-task-publication/tracker-analysis-task-publication.service";
import { TrackerAnalysisTestCasesMarkdownService } from "./services/tracker-analysis-test-cases-markdown/tracker-analysis-test-cases-markdown.service";

@Module({
  imports: [AnalysisAgentModule, PostgresPersistenceModule, TmsBoundaryModule],
  providers: [
    TrackerAnalysisTaskDraftFactoryService,
    TrackerAnalysisReviewMarkdownService,
    TrackerAnalysisTestCasesMarkdownService,
    TrackerAnalysisResultCommentFactoryService,
    TrackerAnalysisResultPublicationService,
    TrackerAnalysisTaskPublicationService,
  ],
  exports: [
    TrackerAnalysisTaskPublicationService,
    TrackerAnalysisResultPublicationService,
  ],
})
export class TrackerAnalysisTasksModule {}
