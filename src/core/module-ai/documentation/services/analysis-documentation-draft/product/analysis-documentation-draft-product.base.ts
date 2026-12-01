import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationSourceReference,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisDocumentationDraftSummaryBase } from "../summary/analysis-documentation-draft-summary.base";

export abstract class AnalysisDocumentationDraftProductBase extends AnalysisDocumentationDraftSummaryBase {
  protected renderProductDocumentationBody(input: Readonly<{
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
    const testCases = input.testCases;

    return [
      `# ${input.title}`,
      "",
      "> Документ фиксирует поведение продукта: что меняется, какой сценарий должен работать, какие правила и ограничения важны для команды.",
      "",
      "## Кратко",
      ...this.renderProductOverview(input),
      "",
      "## Scope и границы",
      ...this.renderBusinessContext(input),
      "",
      "## Сценарии поведения",
      "### Основной поток",
      ...this.renderScenarioSection(testCases, "positive"),
      "",
      "### Исключения и edge cases",
      ...this.renderScenarioSection(testCases, "negative"),
      "",
      "## Бизнес-правила и ограничения",
      ...this.renderBusinessRules(input),
      "",
      "## Данные, статусы и интеграции",
      ...this.renderOperationalContext(input),
      "",
      "## QA и проверки",
      ...this.renderQaSection(input),
      "",
      "## Требует уточнения перед релизом",
      ...this.renderDocumentationClarifications(input.requirementsReview),
      "",
      "## Источники",
      ...this.renderSourceLinks(input.sourceReferences),
    ].join("\n");
  }

  protected renderProductDocumentationBodyEn(input: Readonly<{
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
    const testCases = input.testCases;

    return [
      `# ${input.title}`,
      "",
      "> This document captures product behavior: what changes, which scenario must work, and which rules and constraints matter for the team.",
      "",
      "## Overview",
      ...this.renderProductOverviewEn(input),
      "",
      "## Scope And Boundaries",
      ...this.renderBusinessContextEn(input),
      "",
      "## Behavior Scenarios",
      "### Main Flow",
      ...this.renderScenarioSectionEn(testCases, "positive"),
      "",
      "### Exceptions And Edge Cases",
      ...this.renderScenarioSectionEn(testCases, "negative"),
      "",
      "## Business Rules And Constraints",
      ...this.renderBusinessRulesEn(input),
      "",
      "## Data, Statuses And Integrations",
      ...this.renderOperationalContextEn(input),
      "",
      "## QA And Checks",
      ...this.renderQaSectionEn(input),
      "",
      "## Requires Clarification Before Release",
      ...this.renderDocumentationClarificationsEn(input.requirementsReview),
      "",
      "## Sources",
      ...this.renderSourceLinksEn(input.sourceReferences),
    ].join("\n");
  }

  private renderProductOverview(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const summary = this.resolveProductSummary(input);
    const scope = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.scope ?? [],
      5,
    );
    const systems = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.systems ?? [],
      5,
    );
    const qaFocus = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.qaFocus ?? [],
      4,
    );

    return [
      "| Вопрос | Ответ |",
      "| --- | --- |",
      `| Что меняется | ${this.truncate(summary, 560)} |`,
      `| Какой пользовательский путь должен работать | ${scope.length > 0 ? scope.join("; ") : "Сценарий требует уточнения по исходным задачам."} |`,
      `| Какие системы участвуют | ${systems.length > 0 ? systems.join("; ") : "Системы и интеграции не выделены в источниках."} |`,
      `| Что важно подтвердить перед релизом | ${qaFocus.length > 0 ? qaFocus.join("; ") : "Нужно подтвердить основной сценарий, ограничения и открытые вопросы ниже."} |`,
    ];
  }

  private renderProductOverviewEn(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): readonly string[] {
    const summary = this.resolveProductSummaryEn(input);
    const scope = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.scope ?? [],
      5,
    );
    const systems = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.systems ?? [],
      5,
    );
    const qaFocus = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.qaFocus ?? [],
      4,
    );

    return [
      "| Question | Answer |",
      "| --- | --- |",
      `| What changes | ${this.truncateEn(summary, 560)} |`,
      `| Which user journey must work | ${scope.length > 0 ? scope.join("; ") : "The scenario requires clarification from source issues."} |`,
      `| Which systems are involved | ${systems.length > 0 ? systems.join("; ") : "Systems and integrations were not identified in the sources."} |`,
      `| What must be confirmed before release | ${qaFocus.length > 0 ? qaFocus.join("; ") : "Confirm the main scenario, constraints, and open questions below."} |`,
    ];
  }

}
