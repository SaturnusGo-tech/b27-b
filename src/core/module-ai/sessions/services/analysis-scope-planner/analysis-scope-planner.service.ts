import { Injectable } from "@nestjs/common";

import type { NormalizedDocumentationBinding } from "../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type { NormalizedTrackerReference } from "../../../../../sub-modules/sources/references/types/tracker-reference/tracker-reference.types";
import type { AnalysisScopePlan } from "../../types/analysis-scope/analysis-scope.types";

@Injectable()
export class AnalysisScopePlannerService {
  plan(
    roots: readonly NormalizedTrackerReference[],
    documentationBindings: readonly NormalizedDocumentationBinding[],
  ): readonly AnalysisScopePlan[] {
    const bindingsByTrackerSourceId = new Map<
      string,
      NormalizedDocumentationBinding[]
    >();

    for (const binding of documentationBindings) {
      const current = bindingsByTrackerSourceId.get(binding.trackerSourceId) ?? [];
      current.push(binding);
      bindingsByTrackerSourceId.set(binding.trackerSourceId, current);
    }

    return roots.map((root, index) => ({
      scopeId: `scope:${root.key}`,
      scopeIndex: index + 1,
      scopesTotal: roots.length,
      root,
      documentationBindings:
        bindingsByTrackerSourceId.get(root.canonicalId) ?? [],
    }));
  }
}
