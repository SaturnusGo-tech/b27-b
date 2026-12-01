import { Injectable } from "@nestjs/common";

import { AiOutputError } from "../../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";

@Injectable()
export class RequirementsReviewPreflightGuard {
  public constructor(private readonly logger: StructuredLoggerService) {}

  public assertGroundedEvidenceExists(context: SourceContext): void {
    if (context.evidenceSegments.length > 0) {
      return;
    }

    const metadata = this.emptyEvidenceMetadata(context);
    this.logger.error(
      "Requirements review blocked because source context has no evidence segments",
      {
        module: "core/module-ai/analysis",
        operation: "requirements_review_preflight",
        code: "AI_SOURCE_CONTEXT_EVIDENCE_EMPTY",
        ...metadata,
        trackerSources: this.trackerSources(context),
        documentationSources: this.documentationSources(context),
        trackerMisses: context.trackerMisses,
        trackerWarningCodes: context.trackerWarnings.map((warning) => warning.code),
        contextWarningCodes: context.warnings.map((warning) => warning.code),
      },
    );

    throw new AiOutputError(
      "AI_SOURCE_CONTEXT_EVIDENCE_EMPTY",
      "Analysis context did not contain evidence segments required for grounded requirements review",
      metadata,
    );
  }

  private emptyEvidenceMetadata(
    context: SourceContext,
  ): Readonly<Record<string, string | number | boolean | null>> {
    const trackerTitleChars = this.sumTrackerTitleChars(context);
    const trackerDescriptionChars = this.sumTrackerDescriptionChars(context);
    const trackerCommentChars = this.sumTrackerCommentChars(context);
    const documentationTextChars = this.sumDocumentationTextChars(context);

    return {
      trackerTasksCount: context.trackerTasks.length,
      trackerMissesCount: context.trackerMisses.length,
      trackerWarningsCount: context.trackerWarnings.length,
      documentationBindingsCount: context.documentationBindings.length,
      contextWarningsCount: context.warnings.length,
      evidenceSegmentsCount: context.evidenceSegments.length,
      aiContextChars: context.aiContextText.length,
      trackerTitleChars,
      trackerDescriptionChars,
      trackerCommentChars,
      documentationTextChars,
      likelyCause: this.resolveEmptyEvidenceLikelyCause(
        context,
        trackerTitleChars,
        trackerDescriptionChars,
        trackerCommentChars,
        documentationTextChars,
      ),
    };
  }

  private trackerSources(context: SourceContext) {
    return context.trackerTasks.map((task) => ({
      key: task.key,
      sourceId: task.sourceId,
      titleChars: task.title.length,
      descriptionChars: task.description.length,
      commentsCount: task.comments.length,
      commentTextChars: task.comments.reduce(
        (total, comment) => total + comment.text.length,
        0,
      ),
      linksCount: task.links.length,
      status: task.status,
      issueType: task.issueType,
    }));
  }

  private documentationSources(context: SourceContext) {
    return context.documentationBindings.map((binding) => ({
      sourceId: binding.documentation.sourceId,
      trackerKey: binding.trackerKey,
      sourceKind: binding.sourceKind,
      contentType: binding.documentation.contentType,
      textChars: binding.documentation.text.length,
      truncated: binding.documentation.truncated,
    }));
  }

  private sumTrackerTitleChars(context: SourceContext): number {
    return context.trackerTasks.reduce(
      (total, task) => total + task.title.length,
      0,
    );
  }

  private sumTrackerDescriptionChars(context: SourceContext): number {
    return context.trackerTasks.reduce(
      (total, task) => total + task.description.length,
      0,
    );
  }

  private sumTrackerCommentChars(context: SourceContext): number {
    return context.trackerTasks.reduce(
      (total, task) =>
        total +
        task.comments.reduce(
          (commentTotal, comment) => commentTotal + comment.text.length,
          0,
        ),
      0,
    );
  }

  private sumDocumentationTextChars(context: SourceContext): number {
    return context.documentationBindings.reduce(
      (total, binding) => total + binding.documentation.text.length,
      0,
    );
  }

  private resolveEmptyEvidenceLikelyCause(
    context: SourceContext,
    trackerTitleChars: number,
    trackerDescriptionChars: number,
    trackerCommentChars: number,
    documentationTextChars: number,
  ): string {
    if (context.trackerTasks.length === 0 && context.documentationBindings.length === 0) {
      return "no_tracker_tasks_or_documentation_sources";
    }

    if (
      trackerTitleChars === 0 &&
      trackerDescriptionChars === 0 &&
      trackerCommentChars === 0 &&
      documentationTextChars === 0
    ) {
      return "all_source_texts_empty";
    }

    return "source_text_present_but_no_evidence_segments";
  }
}
