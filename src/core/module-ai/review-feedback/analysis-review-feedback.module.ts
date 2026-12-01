import { Module } from "@nestjs/common";

import { PostgresPersistenceModule } from "../../../shared/persistence/postgres-persistence.module";
import { AnalysisReviewFeedbackController } from "./controllers/analysis-review-feedback/analysis-review-feedback.controller";
import { AnalysisReviewFeedbackRepository } from "./repositories/analysis-review-feedback/analysis-review-feedback.repository";
import { AnalysisReviewFeedbackService } from "./services/analysis-review-feedback/analysis-review-feedback.service";

@Module({
  imports: [PostgresPersistenceModule],
  controllers: [AnalysisReviewFeedbackController],
  providers: [AnalysisReviewFeedbackRepository, AnalysisReviewFeedbackService],
})
export class AnalysisReviewFeedbackModule {}
