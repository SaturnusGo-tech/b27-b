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
import { AnalysisDocumentationDraftUtilsBase } from "../utils/analysis-documentation-draft-utils.base";

export abstract class AnalysisDocumentationDraftSourcesBase extends AnalysisDocumentationDraftUtilsBase {
  protected buildSourceReferences(
    context: SourceContext,
    plan: AnalysisScopePlan,
  ): readonly AnalysisDocumentationSourceReference[] {
    const taskRefs = context.trackerTasks.map((task) => ({
      sourceId: task.sourceId,
      sourceType: this.sourceTypeForTask(task, plan),
      title: `${task.key}: ${task.title || "без названия"}`,
      href: task.browserUrl,
      summary: this.truncate(task.description || task.title, MAX_REFERENCE_SUMMARY_CHARS),
    }));
    const commentRefs = context.trackerTasks.flatMap((task) =>
      task.comments.slice(0, MAX_SECTION_ITEMS).map((comment, index) => ({
        sourceId: `${task.sourceId}:comment:${index + 1}`,
        sourceType: "comment" as const,
        title: `${task.key} · комментарий ${index + 1}`,
        href: task.browserUrl,
        summary: this.truncate(comment.text, MAX_REFERENCE_SUMMARY_CHARS),
      })),
    );
    const docRefs = context.documentationBindings.map((binding) => ({
      sourceId: binding.documentation.sourceId,
      sourceType: binding.sourceKind === "wiki" ? "wiki" as const : "external_doc" as const,
      title: this.documentTitle(binding.documentation.finalUrl),
      href: binding.documentation.finalUrl,
      summary: this.truncate(binding.documentation.text, MAX_REFERENCE_SUMMARY_CHARS),
    }));

    return [...taskRefs, ...commentRefs, ...docRefs];
  }

  protected renderSourceLinks(
    references: readonly AnalysisDocumentationSourceReference[],
  ): readonly string[] {
    if (references.length === 0) return ["- Источники не найдены."];

    return [
      "| # | Тип | Источник |",
      "| --- | --- | --- |",
      ...references.slice(0, MAX_SECTION_ITEMS).map((reference, index) => {
        const title = this.cleanVisibleTrackerTitle(reference.title);
        const source = reference.href ? `[${title}](${reference.href})` : title;
        return `| ${index + 1} | ${this.sourceTypeLabel(reference.sourceType)} | ${source} |`;
      }),
    ];
  }

  protected renderSourceLinksEn(
    references: readonly AnalysisDocumentationSourceReference[],
  ): readonly string[] {
    if (references.length === 0) return ["- No sources were found."];

    return [
      "| # | Type | Source |",
      "| --- | --- | --- |",
      ...references.slice(0, MAX_SECTION_ITEMS).map((reference, index) => {
        const title = this.cleanVisibleTrackerTitle(reference.title);
        const source = reference.href ? `[${title}](${reference.href})` : title;
        return `| ${index + 1} | ${this.sourceTypeLabelEn(reference.sourceType)} | ${source} |`;
      }),
    ];
  }

  protected renderAuditMetadata(input: Readonly<{
    sessionId: string;
    plan: AnalysisScopePlan;
    generatedAt: string;
  }>): readonly string[] {
    return [
      `- Sova runId: \`${input.sessionId}\``,
      `- Root issue: \`${input.plan.root.key}\``,
      `- Scope: \`${input.plan.scopeId}\``,
      `- Generated at: ${input.generatedAt}`,
      "- Источник: draft подготовлен Sova agent по evidence из Tracker, комментариев, документации и test artifacts.",
    ];
  }

  protected renderAuditMetadataEn(input: Readonly<{
    sessionId: string;
    plan: AnalysisScopePlan;
    generatedAt: string;
  }>): readonly string[] {
    return [
      `- Sova runId: \`${input.sessionId}\``,
      `- Root issue: \`${input.plan.root.key}\``,
      `- Scope: \`${input.plan.scopeId}\``,
      `- Generated at: ${input.generatedAt}`,
      "- Source: draft prepared by Sova agent from Tracker evidence, comments, documentation, and test artifacts.",
    ];
  }

  private sourceTypeLabel(
    sourceType: AnalysisDocumentationSourceReference["sourceType"],
  ): string {
    const labels: Record<AnalysisDocumentationSourceReference["sourceType"], string> = {
      epic: "Root-задача",
      issue: "Связанная задача",
      comment: "Комментарий",
      wiki: "Wiki-документ",
      test_case: "Тест-кейс",
      external_doc: "Внешний источник",
    };

    return labels[sourceType];
  }

  private sourceTypeLabelEn(
    sourceType: AnalysisDocumentationSourceReference["sourceType"],
  ): string {
    const labels: Record<AnalysisDocumentationSourceReference["sourceType"], string> = {
      epic: "Root issue",
      issue: "Linked issue",
      comment: "Comment",
      wiki: "Wiki document",
      test_case: "Test case",
      external_doc: "External source",
    };

    return labels[sourceType];
  }

}
