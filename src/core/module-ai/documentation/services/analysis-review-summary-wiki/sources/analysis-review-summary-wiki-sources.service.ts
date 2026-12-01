import { Injectable } from "@nestjs/common";

import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopeExecutionResult } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisDocumentationSourceReference } from "../../../types/analysis-documentation/analysis-documentation.types";

@Injectable()
export class AnalysisReviewSummaryWikiSourcesService {
  buildTitle(result: AnalysisScopeExecutionResult): string {
    const rootKey = result.plan.root.key;
    const title = result.contextSnapshot.trackerTitle?.trim();
    return title
      ? `${rootKey}: ${title}. Разбор для QA`
      : `${rootKey}: разбор для QA`;
  }

  buildReferences(
    result: AnalysisScopeExecutionResult,
  ): readonly AnalysisDocumentationSourceReference[] {
    const context = result.contextSnapshot.context;
    return [
      ...this.taskReferences(context, result),
      ...context.documentationBindings.map((binding) => ({
        sourceId: binding.documentation.sourceId,
        sourceType:
          binding.sourceKind === "wiki" ? "wiki" as const : "external_doc" as const,
        title: this.documentTitle(binding.documentation.finalUrl),
        href: binding.documentation.finalUrl,
        summary: this.truncate(binding.documentation.text, 500),
      })),
    ];
  }

  private taskReferences(
    context: SourceContext,
    result: AnalysisScopeExecutionResult,
  ): readonly AnalysisDocumentationSourceReference[] {
    const rootKey = result.plan.root.key.toUpperCase();
    return context.trackerTasks.map((task) => ({
      sourceId: task.sourceId,
      sourceType:
        task.key.toUpperCase() === rootKey ? "epic" as const : "issue" as const,
      title: `${task.key}: ${task.title || "без названия"}`,
      href: task.browserUrl,
      summary: this.truncate(task.description || task.title, 500),
    }));
  }

  private documentTitle(url: string): string {
    try {
      const parsed = new URL(url);
      const path = parsed.pathname.replace(/^\/+|\/+$/g, "");
      return path ? `${parsed.hostname}/${path}` : parsed.hostname;
    } catch {
      return url;
    }
  }

  private truncate(value: string | null, limit: number): string {
    const normalized = String(value ?? "").replace(/\s+/g, " ").trim();
    if (!normalized) return "Нет текстового описания.";
    if (normalized.length <= limit) return normalized;
    return `${normalized.slice(0, Math.max(0, limit - 1)).trim()}…`;
  }
}
