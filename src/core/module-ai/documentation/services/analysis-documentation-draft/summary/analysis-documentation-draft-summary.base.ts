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
import { AnalysisDocumentationDraftSectionsBase } from "../sections/analysis-documentation-draft-sections.base";

export abstract class AnalysisDocumentationDraftSummaryBase extends AnalysisDocumentationDraftSectionsBase {
  protected renderSovaSummary(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
    decision: AnalysisDocumentationDecision;
  }>): readonly string[] {
    const findingsCount = this.countReviewFindings(input.requirementsReview);
    const testCasesCount = input.testCases?.cases.length ?? 0;
    const imageAttachmentsCount = this.decisionSignalNumber(
      input.decision,
      "image_attachments_present",
      "imageAttachments",
    );
    const imageScopeSuffix = imageAttachmentsCount > 0
      ? `, изображений/скриншотов: ${imageAttachmentsCount}`
      : "";

    return [
      `- Что сделал Sova: собрал контекст root-задачи \`${input.plan.root.key}\`, связанных задач, комментариев и привязанных документов; сформировал grounded analysis artifacts и проверил применимость Wiki-документации.`,
      `- Scope: задач Tracker: ${input.context.trackerTasks.length}, комментариев: ${this.countComments(input.context)}, документов: ${input.context.documentationBindings.length}, evidence-сегментов: ${input.context.evidenceSegments.length}${imageScopeSuffix}.`,
      `- Артефакты: findings review: ${findingsCount}, вопросов: ${input.requirementsReview?.questions.length ?? 0}, тест-кейсов: ${testCasesCount}.`,
      `- Решение по Wiki: \`${input.decision.status}\`, confidence: \`${input.decision.confidence}\`, reason: \`${input.decision.reasonCode}\`.`,
      `- Вывод: ${input.decision.safeMessage}`,
    ];
  }

  protected renderSovaSummaryEn(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
    decision: AnalysisDocumentationDecision;
  }>): readonly string[] {
    const findingsCount = this.countReviewFindings(input.requirementsReview);
    const testCasesCount = input.testCases?.cases.length ?? 0;
    const imageAttachmentsCount = this.decisionSignalNumber(
      input.decision,
      "image_attachments_present",
      "imageAttachments",
    );
    const imageScopeSuffix = imageAttachmentsCount > 0
      ? `, image/screenshot attachments: ${imageAttachmentsCount}`
      : "";

    return [
      `- What Sova did: collected context for root issue \`${input.plan.root.key}\`, linked issues, comments, and attached documentation; generated grounded analysis artifacts and checked whether Wiki documentation is applicable.`,
      `- Scope: Tracker issues: ${input.context.trackerTasks.length}, comments: ${this.countComments(input.context)}, documents: ${input.context.documentationBindings.length}, evidence segments: ${input.context.evidenceSegments.length}${imageScopeSuffix}.`,
      `- Artifacts: review findings: ${findingsCount}, questions: ${input.requirementsReview?.questions.length ?? 0}, test cases: ${testCasesCount}.`,
      `- Wiki decision: \`${input.decision.status}\`, confidence: \`${input.decision.confidence}\`, reason: \`${input.decision.reasonCode}\`.`,
      `- Outcome: ${this.renderDecisionSafeMessageEn(input.decision)}`,
    ];
  }

  protected renderDecisionSafeMessageEn(
    decision: AnalysisDocumentationDecision,
  ): string {
    if (decision.status === "product_documentation") {
      return "Wiki documentation is applicable: the scope contains domain logic, business rules, or testable user scenarios.";
    }

    if (decision.status === "needs_human_review") {
      return "Sova found mixed or insufficient signals, so a human should review the scope before publishing product documentation.";
    }

    return "Sova did not find enough product-level signals to publish a business Wiki page automatically.";
  }

  protected resolveProductSummary(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): string {
    const taskGoal = input.requirementsReview?.taskSummary.goal?.trim();
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const rootText = rootTask?.description?.trim() || rootTask?.title?.trim();
    const executiveSummary = input.requirementsReview?.executiveSummary?.trim();

    const parts = [taskGoal, rootText, executiveSummary]
      .map((value) => this.cleanDocumentationText(value ?? ""))
      .filter((value) => value && !this.isInternalDocumentationNoise(value));
    const uniqueParts = this.uniqueCleanItems(parts, 2);

    if (uniqueParts.length > 0) {
      return this.truncate(uniqueParts.join(" "), MAX_LONG_TEXT_CHARS);
    }

    return "Суть продукта не выделена автоматически: в источниках нет достаточного описания назначения изменения.";
  }

  protected resolveProductSummaryEn(input: Readonly<{
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
  }>): string {
    const taskGoal = input.requirementsReview?.taskSummary.goal?.trim();
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const rootText = rootTask?.description?.trim() || rootTask?.title?.trim();
    const executiveSummary = input.requirementsReview?.executiveSummary?.trim();

    const parts = [taskGoal, rootText, executiveSummary]
      .map((value) => this.cleanDocumentationText(value ?? ""))
      .filter((value) => value && !this.isInternalDocumentationNoise(value));
    const uniqueParts = this.uniqueCleanItems(parts, 2);

    if (uniqueParts.length > 0) {
      return this.truncateEn(uniqueParts.join(" "), MAX_LONG_TEXT_CHARS);
    }

    return "Sova could not extract the product purpose automatically: the sources do not contain enough description of the intended change.";
  }

}
