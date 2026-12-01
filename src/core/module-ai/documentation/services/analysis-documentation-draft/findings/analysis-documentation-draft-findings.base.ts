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
import { AnalysisDocumentationDraftSignalsBase } from "../signals/analysis-documentation-draft-signals.base";

export abstract class AnalysisDocumentationDraftFindingsBase extends AnalysisDocumentationDraftSignalsBase {
  protected renderFindings(
    findings: readonly RequirementsFinding[],
  ): readonly string[] {
    if (findings.length === 0) return ["- Значимых пунктов не найдено."];

    return findings.slice(0, MAX_SECTION_ITEMS).map(
      (finding) =>
        `- **${this.cleanFindingTitle(finding)}**: ${this.truncate(this.cleanFindingDescription(finding), 320)}${this.renderSources(finding.sourceIds)}`,
    );
  }

  protected renderFindingsEn(
    findings: readonly RequirementsFinding[],
  ): readonly string[] {
    if (findings.length === 0) return ["- No significant items were found."];

    return findings.slice(0, MAX_SECTION_ITEMS).map(
      (finding) =>
        `- **${this.cleanFindingTitle(finding)}**: ${this.truncateEn(this.cleanFindingDescription(finding), 320)}${this.renderSourcesEn(finding.sourceIds)}`,
    );
  }

  protected renderQuestions(
    questions: readonly RequirementsQuestion[],
  ): readonly string[] {
    if (questions.length === 0) return ["- Открытых вопросов нет."];

    return questions.slice(0, MAX_SECTION_ITEMS).map(
      (question) =>
        `- ${this.cleanDocumentationText(question.question)}: ${this.truncate(this.cleanDocumentationText(question.rationale), 260)}${this.renderSources(question.sourceIds)}`,
    );
  }

  protected renderQuestionsEn(
    questions: readonly RequirementsQuestion[],
  ): readonly string[] {
    if (questions.length === 0) return ["- No open questions."];

    return questions.slice(0, MAX_SECTION_ITEMS).map(
      (question) =>
        `- ${this.cleanDocumentationText(question.question)}: ${this.truncateEn(this.cleanDocumentationText(question.rationale), 260)}${this.renderSourcesEn(question.sourceIds)}`,
    );
  }

  protected renderDocumentationClarifications(
    review: RequirementsReviewArtifact | null,
  ): readonly string[] {
    if (!review) {
      return ["- Незакрытые вопросы не сформированы: review требований отсутствует."];
    }

    const sections = [
      this.renderFindingGroup("### Противоречия", review.contradictions, 3),
      this.renderFindingGroup("### Неоднозначности", review.ambiguities, 3),
      this.renderFindingGroup("### Пробелы в постановке", review.gaps, 3),
      this.renderFindingGroup("### Нетестируемые зоны", review.nonTestableAreas, 3),
      this.renderFindingGroup("### Риски реализации", review.risks, 3),
      this.renderQuestionGroup("### Открытые вопросы", review.questions, 5),
    ].flat();

    return sections.length > 0
      ? sections
      : ["- Критичных уточнений по документации не выделено."];
  }

  protected renderDocumentationClarificationsEn(
    review: RequirementsReviewArtifact | null,
  ): readonly string[] {
    if (!review) {
      return ["- Open clarifications were not generated because requirements review is missing."];
    }

    const sections = [
      this.renderFindingGroupEn("### Contradictions", review.contradictions, 3),
      this.renderFindingGroupEn("### Ambiguities", review.ambiguities, 3),
      this.renderFindingGroupEn("### Requirement Gaps", review.gaps, 3),
      this.renderFindingGroupEn("### Non-Testable Areas", review.nonTestableAreas, 3),
      this.renderFindingGroupEn("### Implementation Risks", review.risks, 3),
      this.renderQuestionGroupEn("### Open Questions", review.questions, 5),
    ].flat();

    return sections.length > 0
      ? sections
      : ["- No critical documentation clarifications were identified."];
  }

  private renderFindingGroup(
    title: string,
    findings: readonly RequirementsFinding[],
    limit: number,
  ): readonly string[] {
    if (findings.length === 0) return [];

    return [
      title,
      ...findings.slice(0, limit).map(
        (finding) =>
          `- **${this.cleanFindingTitle(finding)}**: ${this.truncate(this.cleanFindingDescription(finding), 280)}`,
      ),
      "",
    ];
  }

  private renderFindingGroupEn(
    title: string,
    findings: readonly RequirementsFinding[],
    limit: number,
  ): readonly string[] {
    if (findings.length === 0) return [];

    return [
      title,
      ...findings.slice(0, limit).map(
        (finding) =>
          `- **${this.cleanFindingTitle(finding)}**: ${this.truncateEn(this.cleanFindingDescription(finding), 280)}`,
      ),
      "",
    ];
  }

  private renderQuestionGroup(
    title: string,
    questions: readonly RequirementsQuestion[],
    limit: number,
  ): readonly string[] {
    if (questions.length === 0) return [];

    return [
      title,
      ...questions.slice(0, limit).map(
        (question) =>
          `- **${this.cleanDocumentationText(question.question)}**: ${this.truncate(this.cleanDocumentationText(question.rationale), 240)}`,
      ),
      "",
    ];
  }

  private renderQuestionGroupEn(
    title: string,
    questions: readonly RequirementsQuestion[],
    limit: number,
  ): readonly string[] {
    if (questions.length === 0) return [];

    return [
      title,
      ...questions.slice(0, limit).map(
        (question) =>
          `- **${this.cleanDocumentationText(question.question)}**: ${this.truncateEn(this.cleanDocumentationText(question.rationale), 240)}`,
      ),
      "",
    ];
  }

}
