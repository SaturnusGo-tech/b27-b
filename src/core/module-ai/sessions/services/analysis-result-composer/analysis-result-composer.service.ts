import { Injectable } from "@nestjs/common";

import type {
  AnalysisResultArtifact,
  AnalysisScopeResultArtifact,
} from "../../../analysis/types/analysis-result/analysis-result.types";
import type { GeneratedTestCase, TestCasesArtifact } from "../../../analysis/types/test-cases/test-cases.types";
import type { SourceContextIndex } from  "../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopeExecutionResult } from "../../types/analysis-scope/analysis-scope.types";
import type { AnalysisMode } from "../../types/analysis-mode/analysis-mode";
import { RequirementsReviewItemIdentityService } from "../../../analysis/services/requirements-review-item-identity/requirements-review-item-identity.service";
import { ReviewAnalyticsFocusService } from "../../../analysis/services/review-analytics-focus/review-analytics-focus.service";

@Injectable()
export class AnalysisResultComposerService {
  public constructor(
    private readonly reviewItemIdentity: RequirementsReviewItemIdentityService,
    private readonly reviewAnalyticsFocus: ReviewAnalyticsFocusService,
  ) {}

  compose(
    mode: AnalysisMode,
    scopes: readonly AnalysisScopeExecutionResult[],
  ): AnalysisResultArtifact {
    const generatedAt = new Date().toISOString();
    const scopeResults = scopes.map((scope) =>
      this.toScopeResult(scope, generatedAt),
    );

    const resultWithStableReviewIds = this.reviewItemIdentity.decorateResult({
      mode,
      sourceIndex: this.mergeSourceIndexes(
        scopeResults.map((scope) => scope.sourceIndex),
      ),
      scopes: scopeResults,
      requirementsReview:
        scopeResults.length === 1
          ? scopeResults[0]?.requirementsReview ?? null
          : null,
      reviewAnalyticsFocus: null,
      testCases: this.mergeTestCases(scopeResults),
      documentation:
        scopeResults.length === 1 ? scopeResults[0]?.documentation ?? null : null,
      tmsPublication:
        scopeResults.length === 1 ? scopeResults[0]?.tmsPublication ?? null : null,
      aiOutboundAuditTrail: scopeResults.flatMap(
        (scope) => scope.aiOutboundAuditTrail,
      ),
      generatedAt,
    });

    return this.reviewAnalyticsFocus.decorateResult(resultWithStableReviewIds);
  }

  private toScopeResult(
    scope: AnalysisScopeExecutionResult,
    generatedAt: string,
  ): AnalysisScopeResultArtifact {
    return {
      scopeId: scope.plan.scopeId,
      scopeIndex: scope.plan.scopeIndex,
      scopesTotal: scope.plan.scopesTotal,
      trackerKey: scope.plan.root.key,
      trackerReference: scope.plan.root.input,
      trackerTitle: scope.contextSnapshot.trackerTitle,
      documentationCount: scope.boundDocumentation.length,
      sourceIndex: scope.contextSnapshot.context.sourceIndex,
      requirementsReview: scope.requirementsReview,
      testCases: scope.testCases,
      documentation: scope.documentation,
      tmsPublication: scope.tmsPublication ?? null,
      aiOutboundAuditTrail: scope.aiOutboundAuditTrail,
      generatedAt,
    };
  }

  private mergeSourceIndexes(
    indexes: readonly SourceContextIndex[],
  ): SourceContextIndex {
    return {
      primarySourceIds: this.unique(
        indexes.flatMap((index) => index.primarySourceIds),
      ),
      usedSourceIds: this.unique(
        indexes.flatMap((index) => index.usedSourceIds),
      ),
    };
  }

  private mergeTestCases(
    scopes: readonly AnalysisScopeResultArtifact[],
  ): TestCasesArtifact | null {
    const cases = scopes.flatMap((scope) =>
      (scope.testCases?.cases ?? []).map((testCase) =>
        this.prefixTestCaseId(scope.scopeIndex, testCase),
      ),
    );

    return cases.length > 0 ? { cases } : null;
  }

  private prefixTestCaseId(
    scopeIndex: number,
    testCase: GeneratedTestCase,
  ): GeneratedTestCase {
    const rawSuffix = testCase.id.replace(/^TC-/, "");
    const prefix = `TC-S${scopeIndex}-`;
    const maxSuffixLength = Math.max(2, 83 - prefix.length);
    const suffix = rawSuffix.slice(0, maxSuffixLength);

    return {
      ...testCase,
      id: `${prefix}${suffix}`,
    };
  }

  private unique(values: readonly string[]): readonly string[] {
    return [...new Set(values)];
  }
}
