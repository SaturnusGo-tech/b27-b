import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import {
  SOURCE_EVIDENCE_SEGMENT_MAX_CHARS,
  SOURCE_EVIDENCE_SEGMENT_MIN_CHARS,
} from "../../../constants/source-evidence/source-evidence.constants";
import type { BuildSourceEvidenceSegmentsInput } from "../../../types/source-evidence/builder/source-evidence-builder.types";
import type { SourceEvidenceSegment } from "../../../types/source-evidence/model/source-evidence.types";
import { SourceEvidenceSegmentsBase } from "../segments/source-evidence-segments.base";

export abstract class SourceEvidenceDiagnosticsBase extends SourceEvidenceSegmentsBase {
  protected abstract readonly logger: StructuredLoggerService;
  protected logSegmentation(
    input: BuildSourceEvidenceSegmentsInput,
    documentationSegments: readonly SourceEvidenceSegment[],
    trackerSegments: readonly SourceEvidenceSegment[],
    segments: readonly SourceEvidenceSegment[],
  ): void {
    const fields = {
      module: "core/module-ai/context",
      operation: "source_evidence_segmentation",
      trackerTasksCount: input.trackerTasks.length,
      documentationBindingsCount: input.documentationBindings.length,
      evidenceSegmentsCount: segments.length,
      trackerEvidenceSegmentsCount: trackerSegments.length,
      documentationEvidenceSegmentsCount: documentationSegments.length,
      minSegmentChars: SOURCE_EVIDENCE_SEGMENT_MIN_CHARS,
      maxSegmentChars: SOURCE_EVIDENCE_SEGMENT_MAX_CHARS,
      trackerTextInputs: input.trackerTasks.map((task) => ({
        key: task.key,
        sourceId: task.sourceId,
        title: this.summarizeText(task.title),
        description: this.summarizeText(task.description),
        commentsCount: task.comments.length,
        commentTextChars: this.sum(task.comments.map((comment) => comment.text.length)),
        historySignalsCount: task.historySignals.length,
        commentInputs: task.comments.slice(0, 10).map((comment, index) => ({
          index,
          text: this.summarizeText(comment.text),
        })),
      })),
      documentationTextInputs: input.documentationBindings.map((binding) => ({
        sourceId: binding.documentation.sourceId,
        trackerKey: binding.trackerKey,
        sourceKind: binding.sourceKind,
        contentType: binding.documentation.contentType,
        truncated: binding.documentation.truncated,
        text: this.summarizeText(binding.documentation.text),
      })),
      zeroEvidenceReasons:
        segments.length === 0 ? this.resolveZeroEvidenceReasons(input) : [],
    };

    if (segments.length === 0) {
      this.logger.warn("Source evidence segmentation produced no segments", fields);
      return;
    }

    this.logger.info("Source evidence segmentation completed", fields);
  }

  protected resolveZeroEvidenceReasons(
    input: BuildSourceEvidenceSegmentsInput,
  ): readonly string[] {
    const textSummaries = [
      ...input.documentationBindings.flatMap((binding) =>
        [this.summarizeText(binding.documentation.text)],
      ),
      ...input.trackerTasks.flatMap((task) => [
        this.summarizeText(task.title),
        this.summarizeText(task.description),
        ...task.comments.map((comment) => this.summarizeText(comment.text)),
      ]),
    ];

    if (input.documentationBindings.length === 0 && input.trackerTasks.length === 0) {
      return ["no_tracker_tasks_or_documentation_sources"];
    }

    if (textSummaries.length === 0) {
      return ["no_candidate_text_inputs"];
    }

    if (textSummaries.every((summary) => summary.originalChars === 0)) {
      return ["all_candidate_texts_empty"];
    }

    if (textSummaries.every((summary) => summary.eligibleParagraphs === 0)) {
      return ["all_candidate_texts_below_min_segment_chars"];
    }

    return ["candidate_texts_present_but_no_segments_built"];
  }

  protected summarizeText(value: string): Readonly<{
    originalChars: number;
    normalizedChars: number;
    paragraphs: number;
    eligibleParagraphs: number;
  }> {
    const paragraphs = this.normalizeParagraphs(value);

    return {
      originalChars: value.length,
      normalizedChars: paragraphs.reduce(
        (total, paragraph) => total + paragraph.length,
        0,
      ),
      paragraphs: paragraphs.length,
      eligibleParagraphs: paragraphs.filter(
        (paragraph) => paragraph.length >= SOURCE_EVIDENCE_SEGMENT_MIN_CHARS,
      ).length,
    };
  }

  protected sum(values: readonly number[]): number {
    return values.reduce((total, value) => total + value, 0);
  }

}
