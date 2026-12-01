import { Module } from "@nestjs/common";

import { WikiModule } from "../../../sub-modules/wiki/wiki.module";
import { ObservabilityModule } from "../../../shared/observability/observability.module";
import { AnalysisDocumentationDecisionService } from "./services/analysis-documentation-decision/analysis-documentation-decision.service";
import { AnalysisDocumentationDraftService } from "./services/analysis-documentation-draft/analysis-documentation-draft.service";
import { AnalysisReviewSummaryWikiService } from "./services/analysis-review-summary-wiki/analysis-review-summary-wiki.service";
import { AnalysisReviewSummaryWikiContentService } from "./services/analysis-review-summary-wiki/content/analysis-review-summary-wiki-content.service";
import { AnalysisReviewSummaryWikiSourcesService } from "./services/analysis-review-summary-wiki/sources/analysis-review-summary-wiki-sources.service";
import { AnalysisWikiPublicationService } from "./services/analysis-wiki-publication/analysis-wiki-publication.service";

@Module({
  imports: [WikiModule, ObservabilityModule],
  providers: [
    AnalysisDocumentationDecisionService,
    AnalysisDocumentationDraftService,
    AnalysisReviewSummaryWikiContentService,
    AnalysisReviewSummaryWikiSourcesService,
    AnalysisReviewSummaryWikiService,
    AnalysisWikiPublicationService,
  ],
  exports: [
    AnalysisDocumentationDecisionService,
    AnalysisDocumentationDraftService,
    AnalysisReviewSummaryWikiService,
    AnalysisWikiPublicationService,
  ],
})
export class AnalysisDocumentationModule {}
