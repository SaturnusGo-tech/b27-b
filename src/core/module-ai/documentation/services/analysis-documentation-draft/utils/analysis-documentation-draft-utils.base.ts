import type { RequirementsFinding, RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisDocumentationDecision } from "../../../types/analysis-documentation/analysis-documentation.types";

export abstract class AnalysisDocumentationDraftUtilsBase {
  protected sourceTypeForTask(
    task: SourceContext["trackerTasks"][number],
    plan: AnalysisScopePlan,
  ): "epic" | "issue" {
    const type = (task.issueType ?? "").toLocaleLowerCase("ru");
    const isRoot = task.key.toUpperCase() === plan.root.key.toUpperCase();
    const hasChildRelations = task.links.some((link) => link.relation === "child");
    const looksLikeEpic = type.includes("epic") || type.includes("эпик");

    return isRoot && (looksLikeEpic || hasChildRelations) ? "epic" : "issue";
  }

  protected resolveRootTask(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): SourceContext["trackerTasks"][number] | null {
    return context.trackerTasks.find((task) => task.key === plan.root.key) ??
      context.trackerTasks[0] ??
      null;
  }

  protected orderTasksRootFirst(
    plan: AnalysisScopePlan,
    tasks: SourceContext["trackerTasks"],
  ): readonly SourceContext["trackerTasks"][number][] {
    const rootKey = plan.root.key.toUpperCase();
    return [...tasks].sort((left, right) => {
      const leftIsRoot = left.key.toUpperCase() === rootKey;
      const rightIsRoot = right.key.toUpperCase() === rootKey;
      if (leftIsRoot === rightIsRoot) return 0;
      return leftIsRoot ? -1 : 1;
    });
  }

  protected countReviewFindings(review: RequirementsReviewArtifact | null): number {
    if (!review) return 0;

    return [
      ...review.risks,
      ...review.ambiguities,
      ...review.contradictions,
      ...review.gaps,
      ...review.dependencies,
      ...review.nonTestableAreas,
      ...review.criticalChecks,
    ].length;
  }

  protected countComments(context: SourceContext): number {
    return context.trackerTasks.reduce(
      (total, task) => total + task.comments.length,
      0,
    );
  }

  protected decisionSignalNumber(
    decision: AnalysisDocumentationDecision,
    code: string,
    detailKey: string,
  ): number {
    const value = decision.signals.find((signal) => signal.code === code)
      ?.details[detailKey];

    return typeof value === "number" ? value : 0;
  }

  protected extractBusinessSentences(
    value: string,
    needles: readonly string[],
  ): readonly string[] {
    const normalized = value.replace(/\s+/g, " ").trim();
    if (!normalized) return [];

    return normalized
      .split(/(?<=[.!?。])\s+|;\s+/u)
      .map((sentence) => sentence.trim())
      .filter((sentence) => {
        const lower = sentence.toLocaleLowerCase("ru");
        return needles.some((needle) => lower.includes(needle));
      });
  }

  protected collectSpecificationText(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): string {
    const orderedTasks = this.orderTasksRootFirst(plan, context.trackerTasks);
    const taskText = orderedTasks
      .flatMap((task) => [
        task.title,
        task.description,
        ...task.comments.slice(0, 4).map((comment) => comment.text),
        ...task.historySignals.slice(0, 4).map((signal) => signal.summary),
      ])
      .filter((value): value is string => Boolean(value?.trim()));
    const documentationText = context.documentationBindings
      .map((binding) => binding.documentation.text)
      .filter((value): value is string => Boolean(value?.trim()));
    const evidenceText = context.evidenceSegments
      .map((segment) => segment.quote)
      .filter((value): value is string => Boolean(value?.trim()));

    return this.cleanDocumentationText(
      [...taskText, ...documentationText, ...evidenceText].join("\n"),
    );
  }

  protected uniqueCleanItems(
    values: readonly string[],
    limit: number,
  ): readonly string[] {
    const result: string[] = [];
    const seen = new Set<string>();

    for (const value of values) {
      const cleaned = this.cleanDocumentationText(value);
      if (!cleaned || cleaned === "Нет текстового описания.") continue;

      const key = cleaned.toLocaleLowerCase("ru");
      if (seen.has(key)) continue;

      seen.add(key);
      result.push(cleaned);
      if (result.length >= limit) break;
    }

    return result;
  }

  protected cleanDocumentationText(value: string): string {
    return value
      .replace(/\btracker:[A-Z][A-Z0-9]+-\d+\b/giu, "")
      .replace(/\b[A-Z][A-Z0-9]+-\d+\b\s*[:·-]?\s*/gu, "")
      .replace(/\bChunk ledger:[^.]+\.?/giu, "")
      .replace(/\bЧанк\s+\d+\s*:/giu, "")
      .replace(/Источники?:\s*$/giu, "")
      .replace(/>\s*В ответ на\{data-quotelink=true\}/giu, "")
      .replace(/\s+—\s+/gu, ": ")
      .replace(/—/gu, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  protected isInternalDocumentationNoise(value: string): boolean {
    const lower = value.toLocaleLowerCase("ru");
    return [
      "sova выполнила",
      "chunk ledger",
      "чанк 1",
      "чанк 2",
      "чанк 3",
      "чанк 4",
      "чанк 5",
      "chunk 1",
      "chunk 2",
      "chunk 3",
      "chunk 4",
      "chunk 5",
      "scope выглядит sparse",
      "0 failed",
      "degraded",
      "парольвойти",
    ].some((marker) => lower.includes(marker));
  }

  protected cleanFindingTitle(finding: RequirementsFinding): string {
    return this.cleanDocumentationText(finding.title);
  }

  protected cleanFindingDescription(finding: RequirementsFinding): string {
    return this.cleanDocumentationText(finding.description);
  }

  protected renderSources(sourceIds: readonly string[]): string {
    return "";
  }

  protected renderSourcesEn(sourceIds: readonly string[]): string {
    return "";
  }

  protected cleanVisibleTrackerTitle(value: string): string {
    const cleaned = value
      .replace(/\b[A-Z][A-Z0-9]+-\d+\b\s*[:·-]?\s*/gu, "")
      .replace(/\s+/g, " ")
      .trim();

    return cleaned || "без названия";
  }

  protected documentTitle(url: string): string {
    try {
      const parsed = new URL(url);
      const pathname = parsed.pathname.replace(/^\/+|\/+$/g, "");
      return pathname ? `${parsed.hostname}/${pathname}` : parsed.hostname;
    } catch {
      return url;
    }
  }

  protected truncate(value: string, limit: number): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    if (!normalized) return "Нет текстового описания.";
    if (normalized.length <= limit) return normalized;
    return `${normalized.slice(0, Math.max(0, limit - 1)).trim()}…`;
  }

  protected truncateEn(value: string, limit: number): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    if (!normalized) return "No textual description.";
    if (normalized.length <= limit) return normalized;
    return `${normalized.slice(0, Math.max(0, limit - 1)).trim()}…`;
  }
}
