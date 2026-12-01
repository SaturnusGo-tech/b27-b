import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisDocumentationDecision } from "../../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisDocumentationDraftScopeBase } from "../scope/analysis-documentation-draft-scope.base";

export abstract class AnalysisDocumentationDraftBusinessContextBase extends AnalysisDocumentationDraftScopeBase {
  protected renderBusinessContext(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const orderedTasks = this.orderTasksRootFirst(input.plan, input.context.trackerTasks);
    const goal = input.requirementsReview?.taskSummary.goal?.trim() ?? "";
    const sourceContext = rootTask?.description?.trim() || rootTask?.title?.trim() || "";
    const businessDescription = sourceContext &&
      this.cleanDocumentationText(sourceContext) !== this.cleanDocumentationText(goal)
      ? sourceContext
      : "";
    const scope = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.scope ?? [],
      8,
    );
    const scopeItems = orderedTasks
      .slice(0, 8)
      .map((task, index) => {
        const role = index === 0 ? "Root-задача" : "Связанная задача";
        return `${role}: ${this.cleanVisibleTrackerTitle(task.title || "")}`;
      });
    const productMarkers = rootTask?.tags.length
      ? `- **Продуктовые маркеры:** ${rootTask.tags.join(", ")}.`
      : null;

    return [
      ...(businessDescription
        ? [`- **Контекст:** ${this.truncate(this.cleanDocumentationText(businessDescription), 520)}`]
        : []),
      ...(productMarkers ? [productMarkers] : []),
      ...(scope.length > 0
        ? [`- **Что входит в функциональный scope:** ${scope.join("; ")}.`]
        : []),
      `- **Где описаны границы:** ${scopeItems.length > 0 ? scopeItems.slice(0, 5).join("; ") : "в исходной задаче"}.`,
    ];
  }

  protected renderBusinessContextEn(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const orderedTasks = this.orderTasksRootFirst(input.plan, input.context.trackerTasks);
    const goal = input.requirementsReview?.taskSummary.goal?.trim() ?? "";
    const sourceContext = rootTask?.description?.trim() || rootTask?.title?.trim() || "";
    const businessDescription = sourceContext &&
      this.cleanDocumentationText(sourceContext) !== this.cleanDocumentationText(goal)
      ? sourceContext
      : "";
    const scope = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.scope ?? [],
      8,
    );
    const scopeItems = orderedTasks
      .slice(0, 8)
      .map((task, index) => {
        const role = index === 0 ? "Root issue" : "Linked issue";
        return `${role}: ${this.cleanVisibleTrackerTitle(task.title || "")}`;
      });
    const productMarkers = rootTask?.tags.length
      ? `- **Product markers:** ${rootTask.tags.join(", ")}.`
      : null;

    return [
      ...(businessDescription
        ? [`- **Context:** ${this.truncateEn(this.cleanDocumentationText(businessDescription), 520)}`]
        : []),
      ...(productMarkers ? [productMarkers] : []),
      ...(scope.length > 0
        ? [`- **Functional scope:** ${scope.join("; ")}.`]
        : []),
      `- **Where boundaries are described:** ${scopeItems.length > 0 ? scopeItems.slice(0, 5).join("; ") : "in the source issue"}.`,
    ];
  }

}
