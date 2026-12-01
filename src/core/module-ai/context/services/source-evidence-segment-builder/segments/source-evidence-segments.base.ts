import type { BuildSourceEvidenceSegmentInput, BuildSourceEvidenceSegmentsInput } from "../../../types/source-evidence/builder/source-evidence-builder.types";
import type { SourceEvidenceSegment } from "../../../types/source-evidence/model/source-evidence.types";
import { SourceEvidenceTextSplittingBase } from "../text-splitting/source-evidence-text-splitting.base";

export abstract class SourceEvidenceSegmentsBase extends SourceEvidenceTextSplittingBase {
  protected documentationSegments(
    binding: BuildSourceEvidenceSegmentsInput["documentationBindings"][number],
  ): readonly SourceEvidenceSegment[] {
    const { documentation } = binding;

    return this.buildSegments({
      sourceId: documentation.sourceId,
      sourceKind: binding.sourceKind,
      evidenceKind: "documentation_text",
      label: this.resolveDocumentLabel(documentation.finalUrl),
      href: this.normalizeHref(documentation.finalUrl),
      text: documentation.text,
    });
  }

  protected groupDocumentationByTrackerSourceId(
    bindings: BuildSourceEvidenceSegmentsInput["documentationBindings"],
  ): ReadonlyMap<string, readonly BuildSourceEvidenceSegmentsInput["documentationBindings"][number][]> {
    const grouped = new Map<string, BuildSourceEvidenceSegmentsInput["documentationBindings"][number][]>();

    for (const binding of bindings) {
      const bucket = grouped.get(binding.trackerSourceId);

      if (bucket) {
        bucket.push(binding);
        continue;
      }

      grouped.set(binding.trackerSourceId, [binding]);
    }

    return grouped;
  }

  protected trackerSegments(
    task: BuildSourceEvidenceSegmentsInput["trackerTasks"][number],
  ): readonly SourceEvidenceSegment[] {
    return [
      ...this.buildSegments({
        sourceId: task.sourceId,
        sourceKind: "tracker",
        evidenceKind: "tracker_title",
        label: `${task.key} · заголовок задачи`,
        href: this.normalizeHref(task.browserUrl),
        text: task.title,
      }),
      ...this.buildSegments({
        sourceId: task.sourceId,
        sourceKind: "tracker",
        evidenceKind: "tracker_tags",
        label: `${task.key} · теги и компоненты`,
        href: this.normalizeHref(task.browserUrl),
        text: task.tags.join(", "),
      }),
      ...this.buildSegments({
        sourceId: task.sourceId,
        sourceKind: "tracker",
        evidenceKind: "tracker_description",
        label: `${task.key} · описание задачи`,
        href: this.normalizeHref(task.browserUrl),
        text: task.description,
      }),
      ...task.comments.flatMap((comment) =>
        this.buildSegments({
          sourceId: task.sourceId,
          sourceKind: "tracker",
          evidenceKind: "tracker_comment",
          label: this.resolveCommentLabel(task.key, comment.author),
          href: this.normalizeHref(task.browserUrl),
          text: comment.text,
        }),
      ),
      ...task.historySignals.flatMap((signal) =>
        this.buildSegments({
          sourceId: task.sourceId,
          sourceKind: "tracker",
          evidenceKind: "tracker_history_signal",
          label: this.resolveHistorySignalLabel(task.key, signal.field, signal.severity),
          href: this.normalizeHref(task.browserUrl),
          text: this.historySignalText(signal),
        }),
      ),
    ];
  }

  protected historySignalText(
    signal: BuildSourceEvidenceSegmentsInput["trackerTasks"][number]["historySignals"][number],
  ): string {
    return [
      signal.summary,
      `Почему важно: ${signal.riskReason}`,
      `Severity: ${signal.severity}`,
    ].join("\n");
  }

  protected buildSegments(input: BuildSourceEvidenceSegmentInput): readonly SourceEvidenceSegment[] {
    return this.splitText(input.text).map((quote, index) => ({
      evidenceId: this.createEvidenceId(
        input.sourceId,
        input.evidenceKind,
        index,
        quote,
      ),
      sourceId: input.sourceId,
      sourceKind: input.sourceKind,
      evidenceKind: input.evidenceKind,
      label: input.label,
      quote,
      href: input.href,
    }));
  }

}
