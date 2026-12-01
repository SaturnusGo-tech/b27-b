import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";

import type { AnalysisScopeFingerprint } from "../../types/analysis-scope-fingerprint/analysis-scope-fingerprint.types";
import type { AnalysisScopePlan } from "../../types/analysis-scope/analysis-scope.types";
import type { CreateAnalysisSessionInput } from "../../types/analysis-session/analysis-session.types";

@Injectable()
export class AnalysisScopeFingerprintService {
  createAll(
    input: CreateAnalysisSessionInput,
    plans: readonly AnalysisScopePlan[],
  ): readonly AnalysisScopeFingerprint[] {
    return plans.map((plan) => this.createOne(input, plan));
  }

  private createOne(
    input: CreateAnalysisSessionInput,
    plan: AnalysisScopePlan,
  ): AnalysisScopeFingerprint {
    const normalizedDocumentationUrls = plan.documentationBindings
      .map((binding) => binding.documentationUrl)
      .sort((left, right) => left.localeCompare(right));
    const payload = JSON.stringify({
      rootTrackerKey: plan.root.key,
      includeChildTasks: plan.root.includeChildTasks,
      documentationUrls: normalizedDocumentationUrls,
      mode: input.mode,
      modelSelection: input.modelSelection,
      language: input.language,
      templateCode: input.template.code,
      templateVersion: input.template.version,
    });

    return {
      scopeId: plan.scopeId,
      trackerKey: plan.root.key,
      trackerReference: plan.root.input,
      includeChildTasks: plan.root.includeChildTasks,
      fingerprint: createHash("sha256").update(payload).digest("hex"),
    };
  }
}
