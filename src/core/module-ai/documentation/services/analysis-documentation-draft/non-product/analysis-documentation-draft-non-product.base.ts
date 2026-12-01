import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationSourceReference,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisDocumentationDraftProductBase } from "../product/analysis-documentation-draft-product.base";

export abstract class AnalysisDocumentationDraftNonProductBase extends AnalysisDocumentationDraftProductBase {
  protected renderNonProductDecisionBody(input: Readonly<{
    title: string;
    sessionId: string;
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
    sourceReferences: readonly AnalysisDocumentationSourceReference[];
    decision: AnalysisDocumentationDecision;
    generatedAt: string;
  }>): string {
    const decisionTitle =
      input.decision.status === "needs_human_review"
        ? "Требуется ручная проверка перед Wiki-документацией"
        : "Продуктовая Wiki-документация не требуется";

    return [
      `# ${input.title}`,
      "",
      "## Резюме Sova",
      ...this.renderSovaSummary(input),
      "",
      `## Решение: ${decisionTitle}`,
      input.decision.safeMessage,
      "",
      "## Почему агент не должен публиковать продуктовую страницу автоматически",
      ...this.renderDecisionSignals(input.decision.signals),
      "",
      "## Что Sova всё равно обработала",
      ...this.renderScopeSummary(input.plan, input.context),
      "",
      "## Когда документацию стоит создать вручную",
      "- Если в задаче появятся явные бизнес-правила, пользовательские сценарии, acceptance criteria или тестируемые доменные инварианты.",
      "- Если текущий scope является частью эпика, но продуктовый контекст находится в другой связанной задаче или во внешнем документе, нужно привязать этот источник к запуску Sova.",
      "- Если нужно зафиксировать только техническую реализацию, лучше использовать engineering note, ADR или комментарий в Tracker, а не продуктовую Wiki-страницу.",
      "",
      "## Источники",
      ...this.renderSourceLinks(input.sourceReferences),
      "",
      "## Audit metadata",
      ...this.renderAuditMetadata(input),
    ].join("\n");
  }

  protected renderNonProductDecisionBodyEn(input: Readonly<{
    title: string;
    sessionId: string;
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
    sourceReferences: readonly AnalysisDocumentationSourceReference[];
    decision: AnalysisDocumentationDecision;
    generatedAt: string;
  }>): string {
    const decisionTitle =
      input.decision.status === "needs_human_review"
        ? "Human review is required before Wiki documentation"
        : "Product Wiki documentation is not required";

    return [
      `# ${input.title}`,
      "",
      "## Sova Summary",
      ...this.renderSovaSummaryEn(input),
      "",
      `## Decision: ${decisionTitle}`,
      this.renderDecisionSafeMessageEn(input.decision),
      "",
      "## Why Sova Should Not Publish A Product Page Automatically",
      ...this.renderDecisionSignalsEn(input.decision.signals),
      "",
      "## What Sova Still Processed",
      ...this.renderScopeSummaryEn(input.plan, input.context),
      "",
      "## When Documentation Should Be Created Manually",
      "- If the task later receives explicit business rules, user scenarios, acceptance criteria, or testable domain invariants.",
      "- If this scope is part of a larger epic, but the product context lives in another linked issue or an external document, attach that source to the Sova run.",
      "- If the page should only capture technical implementation details, prefer an engineering note, ADR, or Tracker comment instead of a product Wiki page.",
      "",
      "## Sources",
      ...this.renderSourceLinksEn(input.sourceReferences),
      "",
      "## Audit Metadata",
      ...this.renderAuditMetadataEn(input),
    ].join("\n");
  }

}
