import { Injectable } from "@nestjs/common";

import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../../../module-ai/analysis/types/requirements-review/requirements-review.types";

@Injectable()
export class TrackerAnalysisReviewMarkdownService {
  create(review: RequirementsReviewArtifact): string {
    return [
      "## Ревью требований",
      "",
      "### Краткое резюме",
      review.executiveSummary.trim(),
      "",
      ...this.renderFindingSection("Риски", review.risks),
      ...this.renderFindingSection("Неоднозначности", review.ambiguities),
      ...this.renderFindingSection("Противоречия", review.contradictions),
      ...this.renderFindingSection("Пробелы", review.gaps),
      ...this.renderFindingSection("Зависимости", review.dependencies),
      ...this.renderFindingSection(
        "Нетестируемые зоны",
        review.nonTestableAreas,
      ),
      ...this.renderFindingSection(
        "Критичные проверки",
        review.criticalChecks,
      ),
      ...this.renderQuestions(review.questions),
    ]
      .filter((line) => line !== null)
      .join("\n")
      .trim();
  }

  private renderFindingSection(
    title: string,
    findings: readonly RequirementsFinding[],
  ): readonly string[] {
    if (findings.length === 0) {
      return [];
    }

    return [
      "",
      `### ${title} (${findings.length})`,
      "",
      ...findings.flatMap((finding, index) => [
        `${index + 1}. **[${finding.severity}] ${finding.title.trim()}**`,
        `   ${finding.description.trim()}`,
        finding.sourceIds.length > 0
          ? `   Источники: ${finding.sourceIds.map((sourceId) => `\`${sourceId}\``).join(", ")}`
          : null,
        "",
      ]),
    ].filter((line): line is string => line !== null);
  }

  private renderQuestions(
    questions: readonly RequirementsQuestion[],
  ): readonly string[] {
    if (questions.length === 0) {
      return [];
    }

    return [
      "",
      `### Вопросы к постановке (${questions.length})`,
      "",
      ...questions.flatMap((question, index) => [
        `${index + 1}. **${question.question.trim()}**`,
        `   ${question.rationale.trim()}`,
        question.sourceIds.length > 0
          ? `   Источники: ${question.sourceIds.map((sourceId) => `\`${sourceId}\``).join(", ")}`
          : null,
        "",
      ]),
    ].filter((line): line is string => line !== null);
  }
}
