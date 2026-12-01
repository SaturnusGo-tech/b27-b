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
import { AnalysisDocumentationDraftCoverageBase } from "../coverage/analysis-documentation-draft-coverage.base";

export abstract class AnalysisDocumentationDraftRulesBase extends AnalysisDocumentationDraftCoverageBase {
  protected renderBusinessRules(
    input: Readonly<{
      plan: AnalysisScopePlan;
      context: SourceContext;
      requirementsReview: RequirementsReviewArtifact | null;
      testCases: TestCasesArtifact | null;
    }>,
  ): readonly string[] {
    const text = this.collectSpecificationText(input.plan, input.context);
    const explicitRules = this.extractBusinessSentences(text, [
      "долж",
      "нужно",
      "необходимо",
      "обяз",
      "только",
      "нельзя",
      "если ",
      "иначе",
      "после ",
      "при ",
      "когда ",
      "доступ",
      "показы",
      "созда",
      "обнов",
      "статус",
      "acceptance",
      "criteria",
    ]);
    const scopeRules = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.scope ?? [],
      5,
    ).map((item) => `Область поведения: ${item}`);
    const qaRules = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.qaFocus ?? [],
      4,
    ).map((item) => `Контроль качества: ${item}`);
    const preconditions = this.uniqueCleanItems(
      input.testCases?.cases.flatMap((testCase) => testCase.preconditions) ?? [],
      4,
    ).map((item) => `Предусловие: ${item}`);
    const rules = this.uniqueCleanItems(
      [...scopeRules, ...explicitRules, ...preconditions, ...qaRules],
      MAX_SECTION_ITEMS,
    ).map((rule) => `- ${this.truncate(rule, 340)}`);

    if (rules.length === 0) {
      return [
        "- Явные бизнес-правила не выделены в источниках. Документ фиксирует только найденный контекст; правила нужно уточнить у постановщика.",
      ];
    }

    return rules;
  }

  protected renderBusinessRulesEn(
    input: Readonly<{
      plan: AnalysisScopePlan;
      context: SourceContext;
      requirementsReview: RequirementsReviewArtifact | null;
      testCases: TestCasesArtifact | null;
    }>,
  ): readonly string[] {
    const text = this.collectSpecificationText(input.plan, input.context);
    const explicitRules = this.extractBusinessSentences(text, [
      "must",
      "should",
      "required",
      "only",
      "cannot",
      "if ",
      "else",
      "after ",
      "before ",
      "when ",
      "available",
      "show",
      "create",
      "update",
      "status",
      "acceptance",
      "criteria",
      "долж",
      "нужно",
      "обяз",
      "только",
      "если ",
      "после ",
      "при ",
    ]);
    const scopeRules = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.scope ?? [],
      5,
    ).map((item) => `Behavior scope: ${item}`);
    const qaRules = this.uniqueCleanItems(
      input.requirementsReview?.taskSummary.qaFocus ?? [],
      4,
    ).map((item) => `Quality control: ${item}`);
    const preconditions = this.uniqueCleanItems(
      input.testCases?.cases.flatMap((testCase) => testCase.preconditions) ?? [],
      4,
    ).map((item) => `Precondition: ${item}`);
    const rules = this.uniqueCleanItems(
      [...scopeRules, ...explicitRules, ...preconditions, ...qaRules],
      MAX_SECTION_ITEMS,
    ).map((rule) => `- ${this.truncateEn(rule, 340)}`);

    if (rules.length === 0) {
      return [
        "- Explicit business rules were not identified in the sources. The document captures only discovered context; rules need clarification from the requester.",
      ];
    }

    return rules;
  }

  protected findingLines(
    findings: readonly RequirementsFinding[],
    label: string,
  ): readonly string[] {
    return findings.map(
      (finding) =>
        `- **${label}: ${finding.title}**: ${this.truncate(finding.description, 320)}${this.renderSources(finding.sourceIds)}`,
    );
  }

  protected findingLinesEn(
    findings: readonly RequirementsFinding[],
    label: string,
  ): readonly string[] {
    return findings.map(
      (finding) =>
        `- **${label}: ${finding.title}**: ${this.truncateEn(finding.description, 320)}${this.renderSourcesEn(finding.sourceIds)}`,
    );
  }

}
