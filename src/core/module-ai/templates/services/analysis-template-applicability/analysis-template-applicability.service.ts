import { Injectable } from "@nestjs/common";

import type { NormalizedDocumentationBinding } from "../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type { NormalizedTrackerReference } from "../../../../../sub-modules/sources/references/types/tracker-reference/tracker-reference.types";
import type {
  AnalysisTemplateApplicabilityAssessment,
  AnalysisTemplateApplicabilityIssue,
} from "../../types/analysis-template-applicability/analysis-template-applicability.types";
import type { ResolvedAnalysisTemplate } from "../../types/analysis-template/analysis-template.types";

@Injectable()
export class AnalysisTemplateApplicabilityService {
  assess(
    template: ResolvedAnalysisTemplate,
    roots: readonly NormalizedTrackerReference[],
    bindings: readonly NormalizedDocumentationBinding[],
  ): AnalysisTemplateApplicabilityAssessment {
    const blockingIssues =
      template.code === "linked_scope_context_review"
        ? this.resolveLinkedScopeBlockingIssues(roots)
        : [];

    const warnings =
      template.code === "linked_scope_context_review"
        ? this.resolveLinkedScopeWarnings(roots, bindings)
        : [];

    return {
      status: this.resolveStatus(blockingIssues, warnings),
      template: { code: template.code, version: template.version },
      blockingIssues,
      warnings,
    };
  }

  private resolveLinkedScopeBlockingIssues(
    roots: readonly NormalizedTrackerReference[],
  ): readonly AnalysisTemplateApplicabilityIssue[] {
    const parentRoots = roots.filter((root) => root.includeChildTasks);

    if (parentRoots.length === 0) {
      return [
        {
          code: "ANALYSIS_TEMPLATE_LINKED_CONTEXT_PARENT_ROOT_REQUIRED",
          message:
            "Шаблон «Связанные задачи и документация» рассчитан на родительскую Tracker-задачу с дочерним контекстом. Выберите другой профиль или добавьте задачу как родительскую.",
        },
      ];
    }

    if (parentRoots.length !== roots.length) {
      return [
        {
          code: "ANALYSIS_TEMPLATE_LINKED_CONTEXT_MIXED_ROOTS_NOT_SUPPORTED",
          message:
            "Для этого шаблона нельзя смешивать родительские и обычные Tracker-задачи в одном запуске. Сделайте каждый root-контур родительским или выберите другой профиль.",
        },
      ];
    }

    return [];
  }

  private resolveLinkedScopeWarnings(
    roots: readonly NormalizedTrackerReference[],
    bindings: readonly NormalizedDocumentationBinding[],
  ): readonly AnalysisTemplateApplicabilityIssue[] {
    const warnings: AnalysisTemplateApplicabilityIssue[] = [];

    if (bindings.length === 0) {
      warnings.push({
        code: "ANALYSIS_TEMPLATE_LINKED_CONTEXT_DOCUMENTATION_RECOMMENDED",
        message:
          "Профиль можно запустить без документации, но привязанные документы заметно усилят разбор связанных требований.",
      });
    } else if (this.hasPartialDocumentationCoverage(roots, bindings)) {
      warnings.push({
        code: "ANALYSIS_TEMPLATE_LINKED_CONTEXT_PARTIAL_DOCUMENTATION_COVERAGE",
        message:
          "Документация привязана не ко всем родительским контурам. Сова запустит анализ, но часть scope’ов будет оценена только по Tracker-контексту.",
      });
    }

    if (roots.length > 1) {
      warnings.push({
        code: "ANALYSIS_TEMPLATE_LINKED_CONTEXT_MULTIPLE_SCOPES_ISOLATED",
        message:
          "Добавлено несколько родительских root-задач. Сова применит профиль отдельно к каждому контуру; межscope-синтез между ними не выполняется.",
      });
    }

    return warnings;
  }

  private hasPartialDocumentationCoverage(
    roots: readonly NormalizedTrackerReference[],
    bindings: readonly NormalizedDocumentationBinding[],
  ): boolean {
    const coveredRootIds = new Set(
      bindings.map((binding) => binding.trackerSourceId),
    );

    return roots.some((root) => !coveredRootIds.has(root.canonicalId));
  }

  private resolveStatus(
    blockingIssues: readonly AnalysisTemplateApplicabilityIssue[],
    warnings: readonly AnalysisTemplateApplicabilityIssue[],
  ): AnalysisTemplateApplicabilityAssessment["status"] {
    if (blockingIssues.length > 0) return "blocked";
    if (warnings.length > 0) return "warning";
    return "ready";
  }
}
