import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisDocumentationDecision } from "../../../types/analysis-documentation/analysis-documentation.types";
import { MAX_SECTION_ITEMS } from "../rendering/analysis-documentation-draft-rendering.constants";
import { AnalysisDocumentationDraftActorsBase } from "../actors/analysis-documentation-draft-actors.base";

export abstract class AnalysisDocumentationDraftOperationalBase extends AnalysisDocumentationDraftActorsBase {
  protected renderOperationalContext(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const dependencies = (input.requirementsReview?.dependencies ?? []).map(
      (finding) =>
        `Внешняя зависимость: ${this.cleanFindingTitle(finding)}. ${this.cleanFindingDescription(finding)}`,
    );
    const systems = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.systems ?? [],
      6,
    ).map((system) => `Система/компонент: ${system}`);
    const sourceText = this.collectSpecificationText(input.plan, input.context);
    const operationalSentences = this.extractBusinessSentences(sourceText, [
      "api",
      "интеграц",
      "статус",
      "метк",
      "очеред",
      "роль",
      "прав",
      "уведом",
    ]);
    const result = this.uniqueCleanItems(
      [...systems, ...operationalSentences, ...dependencies],
      MAX_SECTION_ITEMS,
    ).map((item) => `- ${this.truncate(item, 320)}`);

    return result.length > 0
      ? result
      : ["- Данные, статусы и интеграции не выделены в источниках."];
  }

  protected renderOperationalContextEn(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const dependencies = (input.requirementsReview?.dependencies ?? []).map(
      (finding) =>
        `External dependency: ${this.cleanFindingTitle(finding)}. ${this.cleanFindingDescription(finding)}`,
    );
    const systems = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.systems ?? [],
      6,
    ).map((system) => `System/component: ${system}`);
    const sourceText = this.collectSpecificationText(input.plan, input.context);
    const operationalSentences = this.extractBusinessSentences(sourceText, [
      "api",
      "integration",
      "status",
      "label",
      "queue",
      "role",
      "permission",
      "notify",
      "интеграц",
      "статус",
      "метк",
      "очеред",
      "роль",
      "прав",
      "уведом",
    ]);
    const result = this.uniqueCleanItems(
      [...systems, ...operationalSentences, ...dependencies],
      MAX_SECTION_ITEMS,
    ).map((item) => `- ${this.truncateEn(item, 320)}`);

    return result.length > 0
      ? result
      : ["- Data, statuses, and integrations were not identified in the sources."];
  }

}
