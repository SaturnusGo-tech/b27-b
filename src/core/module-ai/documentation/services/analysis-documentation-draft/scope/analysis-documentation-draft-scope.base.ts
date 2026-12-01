import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../../../analysis/types/requirements-review/requirements-review.types";
import type {
  GeneratedTestCase,
  TestCasesArtifact,
} from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationDecisionSignal,
  AnalysisDocumentationSourceReference,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import {
  MAX_LONG_TEXT_CHARS,
  MAX_REFERENCE_SUMMARY_CHARS,
  MAX_SECTION_ITEMS,
} from "../rendering/analysis-documentation-draft-rendering.constants";
import { AnalysisDocumentationDraftRulesBase } from "../rules/analysis-documentation-draft-rules.base";

export abstract class AnalysisDocumentationDraftScopeBase extends AnalysisDocumentationDraftRulesBase {
  protected renderScopeSummary(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): readonly string[] {
    const orderedTasks = this.orderTasksRootFirst(plan, context.trackerTasks);
    const taskLines = orderedTasks.slice(0, MAX_SECTION_ITEMS).map((task) => {
      const metadata = [
        task.issueType ? `type=${task.issueType}` : null,
        task.status ? `status=${task.status}` : null,
        task.tags.length ? `tags=${task.tags.join("|")}` : null,
        task.parentKey ? `parent=${task.parentKey}` : null,
        task.epicKey ? `epic=${task.epicKey}` : null,
      ]
        .filter((item): item is string => item !== null)
        .join(", ");
      const suffix = metadata ? ` (${metadata})` : "";
      const description = this.truncate(task.description || task.title, 220);

      return `- ${this.scopeTaskLabel(task, plan)}${suffix}: ${this.cleanVisibleTrackerTitle(task.title || "")}. ${description}`;
    });

    return [
      "- Root-задача: исходная задача анализа",
      `- Scope id: \`${plan.scopeId}\``,
      ...(
        taskLines.length > 0
          ? taskLines
          : ["- Задачи Tracker не найдены в собранном контексте."]
      ),
    ];
  }

  protected renderScopeSummaryEn(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): readonly string[] {
    const orderedTasks = this.orderTasksRootFirst(plan, context.trackerTasks);
    const taskLines = orderedTasks.slice(0, MAX_SECTION_ITEMS).map((task) => {
      const metadata = [
        task.issueType ? `type=${task.issueType}` : null,
        task.status ? `status=${task.status}` : null,
        task.tags.length ? `tags=${task.tags.join("|")}` : null,
        task.parentKey ? `parent=${task.parentKey}` : null,
        task.epicKey ? `epic=${task.epicKey}` : null,
      ]
        .filter((item): item is string => item !== null)
        .join(", ");
      const suffix = metadata ? ` (${metadata})` : "";
      const description = this.truncateEn(task.description || task.title, 220);

      return `- ${this.scopeTaskLabel(task, plan)}${suffix}: ${this.cleanVisibleTrackerTitle(task.title || "")}. ${description}`;
    });

    return [
      "- Root issue: source analysis issue",
      `- Scope id: \`${plan.scopeId}\``,
      ...(
        taskLines.length > 0
          ? taskLines
          : ["- Tracker issues were not found in the collected context."]
      ),
    ];
  }

  private scopeTaskLabel(
    task: SourceContext["trackerTasks"][number],
    plan: AnalysisScopePlan,
  ): string {
    return task.key.toUpperCase() === plan.root.key.toUpperCase()
      ? "Root-задача"
      : "Связанная задача";
  }

}
