import { Injectable } from "@nestjs/common";

import { DocumentationBindingNormalizerService } from "../../../../../sub-modules/documentation/acquisition/services/documentation-binding-normalizer/documentation-binding-normalizer.service";
import { TrackerReferenceNormalizerService } from "../../../../../sub-modules/sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service";
import type { CreateAnalysisSessionInput } from "../../types/analysis-session/analysis-session.types";
import type { AnalysisScopePlan } from "../../types/analysis-scope/analysis-scope.types";
import { AnalysisScopePlannerService } from "../analysis-scope-planner/analysis-scope-planner.service";

@Injectable()
export class AnalysisScopePreparationService {
  public constructor(
    private readonly references: TrackerReferenceNormalizerService,
    private readonly documentationBindings: DocumentationBindingNormalizerService,
    private readonly planner: AnalysisScopePlannerService,
  ) {}

  prepare(input: CreateAnalysisSessionInput): readonly AnalysisScopePlan[] {
    const roots = this.references.normalizeAll(input.trackerReferences);
    const bindings = this.documentationBindings.normalizeAll(
      input.documentationBindings,
      roots,
    );

    return this.planner.plan(roots, bindings);
  }
}
