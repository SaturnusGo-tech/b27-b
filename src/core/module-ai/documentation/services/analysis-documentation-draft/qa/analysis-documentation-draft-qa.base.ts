import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisDocumentationDecision } from "../../../types/analysis-documentation/analysis-documentation.types";
import { MAX_SECTION_ITEMS } from "../rendering/analysis-documentation-draft-rendering.constants";
import { AnalysisDocumentationDraftOperationalBase } from "../operational/analysis-documentation-draft-operational.base";

export abstract class AnalysisDocumentationDraftQaBase extends AnalysisDocumentationDraftOperationalBase {
  protected renderQaSection(input: Readonly<{
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
  }>): readonly string[] {
    const qaFocus = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.qaFocus ?? [],
      6,
    );
    const criticalChecks = (input.requirementsReview?.criticalChecks ?? [])
      .slice(0, 4)
      .map((finding) =>
        `- ${this.truncate(`${this.cleanFindingTitle(finding)}: ${this.cleanFindingDescription(finding)}`, 320)}`,
      );

    return [
      "### Что проверить",
      ...this.renderCoverage(input.testCases),
      "",
      "### Что важно проверить первым",
      ...(qaFocus.length > 0
        ? qaFocus.map((item) => `- ${this.truncate(item, 260)}`)
        : ["- QA-фокус явно не выделен в источниках. Используйте сценарии и открытые уточнения ниже."]),
      "",
      "### Особо проверить",
      ...(criticalChecks.length > 0
        ? criticalChecks
        : ["- Отдельные критичные проверки не выделены. Основу проверки составляют сценарии и тест-кейсы."]),
    ];
  }

  protected renderQaSectionEn(input: Readonly<{
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
  }>): readonly string[] {
    const qaFocus = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.qaFocus ?? [],
      6,
    );
    const criticalChecks = (input.requirementsReview?.criticalChecks ?? [])
      .slice(0, 4)
      .map((finding) =>
        `- ${this.truncateEn(`${this.cleanFindingTitle(finding)}: ${this.cleanFindingDescription(finding)}`, 320)}`,
      );

    return [
      "### What To Verify",
      ...this.renderCoverageEn(input.testCases),
      "",
      "### What To Check First",
      ...(qaFocus.length > 0
        ? qaFocus.map((item) => `- ${this.truncateEn(item, 260)}`)
        : ["- QA focus was not explicitly identified in the sources. Use scenarios and open clarifications below."]),
      "",
      "### Pay Special Attention To",
      ...(criticalChecks.length > 0
        ? criticalChecks
        : ["- Separate critical checks were not identified. Scenarios and test cases define the base verification scope."]),
    ];
  }

}
