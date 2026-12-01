import { Module } from "@nestjs/common";

import { AnalysisProblemsController } from "./controllers/analysis-problems/analysis-problems.controller";
import { AnalysisProblemClassifierService } from "./services/analysis-problem-classifier/analysis-problem-classifier.service";
import { AnalysisProblemRegistryService } from "./services/analysis-problem-registry/analysis-problem-registry.service";
import { AiModelHealthcheckService } from "./services/ai-model-healthcheck/ai-model-healthcheck.service";
import { AiProviderBackpressureService } from "./services/ai-provider-backpressure/ai-provider-backpressure.service";
import { AiProviderReadinessService } from "./services/ai-provider-readiness/ai-provider-readiness.service";

@Module({
  controllers: [AnalysisProblemsController],
  providers: [
    AnalysisProblemClassifierService,
    AnalysisProblemRegistryService,
    AiProviderBackpressureService,
    AiProviderReadinessService,
    AiModelHealthcheckService,
  ],
  exports: [AnalysisProblemRegistryService, AiModelHealthcheckService, AiProviderBackpressureService, AiProviderReadinessService],
})
export class AiDiagnosticsModule {}
