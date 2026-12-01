import { Injectable } from "@nestjs/common";

import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisTemplateTopology } from "../../types/analysis-template-topology/analysis-template-topology.types";

@Injectable()
export class AnalysisTemplateTopologyResolverService {
  resolve(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): AnalysisTemplateTopology {
    return {
      scopeId: plan.scopeId,
      scopeIndex: plan.scopeIndex,
      scopesTotal: plan.scopesTotal,
      includeChildTasks: plan.root.includeChildTasks,
      trackerTaskCount: context.trackerTasks.length,
      documentationCount: context.documentationBindings.length,
      hasDocumentation: context.documentationBindings.length > 0,
      hasTrackerMisses: context.trackerMisses.length > 0,
      hasTrackerWarnings: context.trackerWarnings.length > 0,
    };
  }
}
