import { Injectable } from "@nestjs/common";

import type { AnalysisScopeExecutionResult } from "../../types/analysis-scope/analysis-scope.types";
import type { AnalysisWarning } from "../../types/analysis-session/analysis-session.types";

@Injectable()
export class AnalysisSessionWarningComposerService {
  compose(
    executions: readonly AnalysisScopeExecutionResult[],
  ): AnalysisWarning[] {
    return executions.flatMap((execution) => [
      ...execution.contextSnapshot.context.warnings,
      ...execution.contextSnapshot.context.trackerMisses.map((task) => ({
        code: task.code,
        message: task.message,
        sourceId: `tracker:${task.key}`,
      })),
    ]);
  }
}
