import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import {
  DOMAIN_KEYWORDS,
  EXPLICIT_NON_PRODUCT_PATTERNS,
  TECHNICAL_ONLY_KEYWORDS,
  TESTABILITY_KEYWORDS,
} from "../catalog/analysis-documentation-decision-catalog.constants";
import type { DocumentationDecisionMetrics } from "./contracts/analysis-documentation-decision-metrics.types";

export abstract class AnalysisDocumentationDecisionMetricsBase {
  protected calculateMetrics(input: Readonly<{
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
  }>): DocumentationDecisionMetrics {
    const sourceText = this.collectSourceText(input.context);
    const reviewFindings = this.collectReviewFindingText(input.requirementsReview);
    const testCaseText = this.collectTestCaseText(input.testCases);
    const searchableText = [sourceText, reviewFindings.text, testCaseText.text]
      .join("\n")
      .toLocaleLowerCase("ru");

    return {
      trackerTasksCount: input.context.trackerTasks.length,
      childTasksCount: input.context.trackerTasks.filter((task) =>
        task.parentKey !== null || task.epicKey !== null,
      ).length,
      commentsCount: input.context.trackerTasks.reduce(
        (total, task) => total + task.comments.length,
        0,
      ),
      imageAttachmentsCount: this.countImageAttachments(input.context),
      documentationBindingsCount: input.context.documentationBindings.length,
      evidenceSegmentsCount: input.context.evidenceSegments.length,
      sourceTextChars: sourceText.length,
      reviewFindingsCount: reviewFindings.count,
      reviewQuestionsCount: input.requirementsReview?.questions.length ?? 0,
      testCasesCount: input.testCases?.cases.length ?? 0,
      positiveTestCasesCount:
        input.testCases?.cases.filter(
          (testCase) =>
            testCase.testType !== "negative" && testCase.testType !== "boundary",
        ).length ?? 0,
      negativeOrBoundaryTestCasesCount:
        input.testCases?.cases.filter(
          (testCase) =>
            testCase.testType === "negative" || testCase.testType === "boundary",
        ).length ?? 0,
      domainKeywordMatches: this.countKeywordMatches(searchableText, DOMAIN_KEYWORDS),
      testabilityKeywordMatches: this.countKeywordMatches(
        searchableText,
        TESTABILITY_KEYWORDS,
      ),
      technicalOnlyKeywordMatches: this.countKeywordMatches(
        searchableText,
        TECHNICAL_ONLY_KEYWORDS,
      ),
      explicitNonProductMatches: this.countKeywordMatches(
        searchableText,
        EXPLICIT_NON_PRODUCT_PATTERNS,
      ),
    };
  }

  protected countImageAttachments(context: SourceContext): number {
    return context.trackerTasks.reduce(
      (total, task) =>
        total +
        task.attachments.filter((attachment) =>
          this.isImageAttachment(attachment.name, attachment.contentType),
        ).length,
      0,
    );
  }

  protected isImageAttachment(name: string, contentType: string | null): boolean {
    if (contentType?.toLocaleLowerCase("ru").startsWith("image/")) {
      return true;
    }

    return /\.(png|jpe?g|webp|gif|bmp|svg)$/iu.test(name);
  }

  protected collectSourceText(context: SourceContext): string {
    return [
      ...context.trackerTasks.flatMap((task) => [
        task.title,
        task.description,
        ...task.comments.map((comment) => comment.text),
      ]),
      ...context.documentationBindings.map((binding) => binding.documentation.text),
      ...context.evidenceSegments.map((segment) => segment.quote),
    ].join("\n");
  }

  protected collectReviewFindingText(
    review: RequirementsReviewArtifact | null,
  ): Readonly<{ text: string; count: number }> {
    if (!review) return { text: "", count: 0 };

    const findings = [
      ...review.criticalChecks,
      ...review.dependencies,
      ...review.gaps,
      ...review.ambiguities,
      ...review.contradictions,
      ...review.risks,
      ...review.nonTestableAreas,
    ];
    const questionText = review.questions
      .map((question) => `${question.question}\n${question.rationale}`)
      .join("\n");

    return {
      text: [
        review.executiveSummary,
        ...findings.map((finding) => `${finding.title}\n${finding.description}`),
        questionText,
      ].join("\n"),
      count: findings.length,
    };
  }

  protected collectTestCaseText(
    testCases: TestCasesArtifact | null,
  ): Readonly<{ text: string }> {
    if (!testCases) return { text: "" };

    return {
      text: testCases.cases
        .map((testCase) =>
          [
            testCase.title,
            testCase.objective,
            ...testCase.preconditions,
            ...testCase.steps.flatMap((step) => [step.action, step.expectedResult]),
          ].join("\n"),
        )
        .join("\n"),
    };
  }

  protected countKeywordMatches(
    text: string,
    keywords: readonly string[],
  ): number {
    if (!text.trim()) return 0;

    return keywords.reduce((total, keyword) => {
      const pattern = this.escapeRegExp(keyword.toLocaleLowerCase("ru"));
      const matches = text.match(new RegExp(pattern, "giu"));
      return total + (matches?.length ?? 0);
    }, 0);
  }

  protected escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
}
