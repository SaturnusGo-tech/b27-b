import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationSourceReference,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisDocumentationDraftNonProductBase } from "../non-product/analysis-documentation-draft-non-product.base";

export abstract class AnalysisDocumentationDraftBodyBase extends AnalysisDocumentationDraftNonProductBase {
  protected renderBody(input: Readonly<{
    title: string;
    sessionId: string;
    language: "ru" | "en";
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
    sourceReferences: readonly AnalysisDocumentationSourceReference[];
    decision: AnalysisDocumentationDecision;
    generatedAt: string;
  }>): string {
    if (input.decision.status !== "product_documentation") {
      if (input.language === "en") {
        return this.renderNonProductDecisionBodyEn(input);
      }

      return this.renderNonProductDecisionBody(input);
    }

    if (input.language === "en") {
      return this.renderProductDocumentationBodyEn(input);
    }

    return this.renderProductDocumentationBody(input);
  }

}
