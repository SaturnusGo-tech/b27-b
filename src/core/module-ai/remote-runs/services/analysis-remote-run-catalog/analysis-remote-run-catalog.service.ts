import { Injectable } from "@nestjs/common";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { ANALYSIS_REMOTE_RUN_SCENARIOS } from "../../constants/analysis-remote-run-scenarios/analysis-remote-run-scenarios.constants";
import type {
  AnalysisRemoteRunScenario,
  AnalysisRemoteRunScenarioId,
} from "../../types/analysis-remote-run/analysis-remote-run.types";

@Injectable()
export class AnalysisRemoteRunCatalogService {
  private readonly scenarios = new Map<string, AnalysisRemoteRunScenario>(
    ANALYSIS_REMOTE_RUN_SCENARIOS.map((scenario) => [scenario.id, scenario]),
  );

  get(scenarioId: string): AnalysisRemoteRunScenario {
    const normalizedScenarioId = scenarioId.trim();
    const scenario = this.scenarios.get(normalizedScenarioId);

    if (!scenario) {
      throw new DomainValidationError(
        "ANALYSIS_REMOTE_RUN_SCENARIO_UNKNOWN",
        "Remote analysis run scenario is not supported",
        { scenarioId: normalizedScenarioId },
      );
    }

    return scenario;
  }

  listIds(): readonly AnalysisRemoteRunScenarioId[] {
    return ANALYSIS_REMOTE_RUN_SCENARIOS.map((scenario) => scenario.id);
  }
}
