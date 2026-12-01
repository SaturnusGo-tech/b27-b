import { Controller, Get, Post } from "@nestjs/common";

import type {
  AiModelHealthcheckSummary,
  AnalysisProblemsSummary,
} from "../../types/analysis-problem.types";
import type { AiProviderReadinessSnapshot } from "../../types/ai-provider-readiness.types";
import { AiModelHealthcheckService } from "../../services/ai-model-healthcheck/ai-model-healthcheck.service";
import { AiProviderReadinessService } from "../../services/ai-provider-readiness/ai-provider-readiness.service";
import { AnalysisProblemRegistryService } from "../../services/analysis-problem-registry/analysis-problem-registry.service";

@Controller("api/analysis/problems")
export class AnalysisProblemsController {
  public constructor(
    private readonly healthcheck: AiModelHealthcheckService,
    private readonly registry: AnalysisProblemRegistryService,
    private readonly readiness: AiProviderReadinessService,
  ) {}

  @Get()
  list(): AnalysisProblemsSummary {
    this.healthcheck.refreshIfStale();
    return this.registry.snapshot();
  }

  @Post("refresh")
  async refresh(): Promise<AnalysisProblemsSummary> {
    await this.healthcheck.refresh("api_refresh");
    return this.registry.snapshot();
  }

  @Get("ai-healthcheck")
  aiHealthcheck(): AiModelHealthcheckSummary {
    this.healthcheck.refreshIfStale();
    return this.healthcheck.snapshot();
  }

  @Post("ai-healthcheck/refresh")
  async refreshAiHealthcheck(): Promise<AiModelHealthcheckSummary> {
    await this.healthcheck.refresh("api_healthcheck_refresh");
    return this.healthcheck.snapshot();
  }

  @Get("ai-provider-readiness")
  aiProviderReadiness(): AiProviderReadinessSnapshot {
    return this.readiness.snapshot();
  }

  @Post("ai-provider-readiness/refresh")
  async refreshAiProviderReadiness(): Promise<AiProviderReadinessSnapshot> {
    return this.readiness.inspectExternalProvider({
      force: true,
      reason: "api_provider_readiness_refresh",
    });
  }
}
