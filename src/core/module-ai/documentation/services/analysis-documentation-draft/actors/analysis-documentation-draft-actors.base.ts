import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisDocumentationDecision } from "../../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisDocumentationDraftBusinessContextBase } from "../business-context/analysis-documentation-draft-business-context.base";

export abstract class AnalysisDocumentationDraftActorsBase extends AnalysisDocumentationDraftBusinessContextBase {
  protected renderActorsAndTriggers(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview?: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const actors = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.actors ?? [],
      6,
    );
    const text = this.collectSpecificationText(input.plan, input.context);
    const triggers = this.extractBusinessSentences(text, [
      "при ",
      "когда ",
      "после ",
      "переход",
      "статус",
      "уведом",
      "триггер",
      "пользователь",
      "клиент",
      "дежур",
    ]);
    const result = [
      ...(actors.length > 0
        ? [`- **Участники:** ${actors.join(", ")}.`]
        : []),
      ...triggers
        .slice(0, 5)
        .map((sentence) => `- **Триггер/условие:** ${this.truncate(sentence, 260)}`),
    ];

    if (result.length === 0) {
      return [
        "- **Участники:** явно не выделены в источниках.",
        "- **Триггер процесса:** явно не выделен в источниках.",
      ];
    }

    return result;
  }

  protected renderActorsAndTriggersEn(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview?: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const actors = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.actors ?? [],
      6,
    );
    const text = this.collectSpecificationText(input.plan, input.context);
    const triggers = this.extractBusinessSentences(text, [
      "when ",
      "after ",
      "before ",
      "transition",
      "status",
      "notify",
      "trigger",
      "user",
      "client",
      "customer",
      "role",
      "при ",
      "когда ",
      "после ",
      "переход",
      "статус",
      "уведом",
      "триггер",
      "пользователь",
      "клиент",
      "дежур",
    ]);
    const result = [
      ...(actors.length > 0
        ? [`- **Actors:** ${actors.join(", ")}.`]
        : []),
      ...triggers
        .slice(0, 5)
        .map((sentence) => `- **Trigger/condition:** ${this.truncateEn(sentence, 260)}`),
    ];

    if (result.length === 0) {
      return [
        "- **Actors:** not explicitly identified in the sources.",
        "- **Process trigger:** not explicitly identified in the sources.",
      ];
    }

    return result;
  }

}
