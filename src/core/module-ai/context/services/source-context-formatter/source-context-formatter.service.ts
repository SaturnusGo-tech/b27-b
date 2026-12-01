import { Injectable } from "@nestjs/common";

import {
  SOURCE_CONTEXT_BLOCK_SEPARATOR,
  SOURCE_CONTEXT_DOCUMENTATION_SCOPE_LINE,
  SOURCE_CONTEXT_EVIDENCE_SEGMENT_SECTION,
  SOURCE_CONTEXT_TRACKER_SCOPE_REFERENCE_SECTION,
  SOURCE_CONTEXT_TRACKER_DOCUMENTATION_BINDING_SECTION,
  SOURCE_CONTEXT_TRACKER_TASK_SECTION,
} from "../../constants/source-context/source-context.constants";
import type { FormatSourceContextInput, FormatSourceContextResult } from "../../types/source-context/formatter/source-context-formatter.types";
import type { SourceEvidenceSegment } from "../../types/source-evidence/model/source-evidence.types";
import { classifySourceEvidenceRole } from "../source-evidence-role-classifier/source-evidence-role-classifier";

type SourceContextBundle = Readonly<{
  sourceId: string;
  header: string;
  evidenceBlocks: readonly string[];
}>;

@Injectable()
export class SourceContextFormatterService {
  public format(input: FormatSourceContextInput): FormatSourceContextResult {
    const segmentsBySourceId = this.groupSegmentsBySourceId(
      input.evidenceSegments,
    );
    const bundles = this.buildBundles(input, segmentsBySourceId);
    const blocks = this.buildBalancedBlocks(input, bundles);
    const maxChars = this.normalizeMaxChars(input.maxChars);

    let accumulated = "";
    let wasTruncated = false;

    for (const block of blocks) {
      const separator =
        accumulated.length === 0 ? "" : SOURCE_CONTEXT_BLOCK_SEPARATOR;
      const candidate = `${accumulated}${separator}${block}`;

      if (candidate.length <= maxChars) {
        accumulated = candidate;
        continue;
      }

      const remaining = maxChars - accumulated.length - separator.length;

      if (remaining > 120 && accumulated.length === 0) {
        accumulated = block.slice(0, remaining).trimEnd();
      }

      wasTruncated = true;
      break;
    }

    return {
      text: accumulated,
      wasTruncated,
    };
  }

  private buildBalancedBlocks(
    input: FormatSourceContextInput,
    bundles: readonly SourceContextBundle[],
  ): readonly string[] {
    return [
      this.scopeCoverageBlock(input, bundles),
      ...input.scopeReferences.map((scopeReference) =>
        this.scopeReferenceHeader(scopeReference),
      ),
      ...bundles.map((bundle) => bundle.header),
      ...this.roundRobinEvidenceBlocks(bundles),
    ];
  }

  private buildBundles(
    input: FormatSourceContextInput,
    segmentsBySourceId: ReadonlyMap<string, readonly SourceEvidenceSegment[]>,
  ): readonly SourceContextBundle[] {
    const documentationByTrackerSourceId = this.groupDocumentationByTrackerSourceId(
      input.documentationBindings,
    );
    const consumedDocumentation = new Set<string>();
    const bundles: SourceContextBundle[] = [];

    for (const task of input.trackerTasks) {
      bundles.push({
        sourceId: task.sourceId,
        header: this.trackerHeader(task),
        evidenceBlocks: this.sourceEvidenceBlocks(task.sourceId, segmentsBySourceId),
      });

      for (const binding of documentationByTrackerSourceId.get(task.sourceId) ?? []) {
        consumedDocumentation.add(binding.documentation.sourceId);
        bundles.push({
          sourceId: binding.documentation.sourceId,
          header: this.documentationBindingHeader(binding),
          evidenceBlocks: this.sourceEvidenceBlocks(
            binding.documentation.sourceId,
            segmentsBySourceId,
          ),
        });
      }
    }

    for (const binding of input.documentationBindings) {
      if (consumedDocumentation.has(binding.documentation.sourceId)) continue;
      bundles.push({
        sourceId: binding.documentation.sourceId,
        header: this.documentationBindingHeader(binding),
        evidenceBlocks: this.sourceEvidenceBlocks(
          binding.documentation.sourceId,
          segmentsBySourceId,
        ),
      });
    }

    return bundles;
  }

  private roundRobinEvidenceBlocks(
    bundles: readonly SourceContextBundle[],
  ): readonly string[] {
    const blocks: string[] = [];
    const maxEvidenceBlocks = Math.max(
      0,
      ...bundles.map((bundle) => bundle.evidenceBlocks.length),
    );

    for (let index = 0; index < maxEvidenceBlocks; index += 1) {
      for (const bundle of bundles) {
        const block = bundle.evidenceBlocks[index];
        if (block) {
          blocks.push(block);
        }
      }
    }

    return blocks;
  }

  private scopeCoverageBlock(
    input: FormatSourceContextInput,
    bundles: readonly SourceContextBundle[],
  ): string {
    const scopeReferenceLines = input.scopeReferences.map((scopeReference, index) =>
      [
        `${index + 1}. ${scopeReference.kind}:${scopeReference.id}`,
        `key=${scopeReference.key}`,
        `title=${scopeReference.title}`,
        `status=${scopeReference.status ?? ""}`,
        `issuesIncluded=${scopeReference.issueKeys.length}`,
        `issuesTotal=${scopeReference.totalIssueKeys}`,
      ].join(" | "),
    );
    const trackerLines = input.trackerTasks.map((task, index) =>
      [
        `${index + 1}. tracker:${task.key}`,
        `sourceId=${task.sourceId}`,
        `title=${task.title}`,
        `type=${task.issueType ?? ""}`,
        `status=${task.status ?? ""}`,
        `parent=${task.parentKey ?? ""}`,
        `epic=${task.epicKey ?? ""}`,
        `comments=${task.comments.length}`,
        `attachments=${task.attachments.length}`,
        `historySignals=${task.historySignals.length}`,
        `links=${task.links.length}`,
      ].join(" | "),
    );
    const documentationLines = input.documentationBindings.map((binding, index) =>
      [
        `${index + 1}. doc:${binding.documentation.sourceId}`,
        `tracker=${binding.trackerKey}`,
        `trackerSourceId=${binding.trackerSourceId}`,
        `kind=${binding.sourceKind}`,
        `url=${binding.documentation.finalUrl}`,
        `textChars=${binding.documentation.text.length}`,
        `truncated=${binding.documentation.truncated}`,
      ].join(" | "),
    );

    return [
      "[SOURCE_COVERAGE_MAP]",
      `scopeReferences=${input.scopeReferences.length}`,
      `trackerTasks=${input.trackerTasks.length}`,
      `documentationSources=${input.documentationBindings.length}`,
      `contextBundles=${bundles.length}`,
      "scope=Use this map to verify that every listed source was considered. Detailed evidence follows in balanced rounds, not grouped only by the first tasks.",
      "SCOPE_REFERENCES:",
      ...scopeReferenceLines,
      "TRACKER_SOURCES:",
      ...trackerLines,
      "DOCUMENTATION_SOURCES:",
      ...documentationLines,
    ].join("\n");
  }

  private scopeReferenceHeader(
    scopeReference: FormatSourceContextInput["scopeReferences"][number],
  ): string {
    const commentLines = scopeReference.comments.slice(0, 20).map((comment, index) =>
      [
        `${index + 1}.`,
        `author=${comment.author ?? ""}`,
        `createdAt=${comment.createdAt ?? ""}`,
        `text=${comment.text}`,
      ].join(" | "),
    );

    return [
      SOURCE_CONTEXT_TRACKER_SCOPE_REFERENCE_SECTION,
      `kind=${scopeReference.kind}`,
      `id=${scopeReference.id}`,
      `key=${scopeReference.key}`,
      `title=${scopeReference.title}`,
      `status=${scopeReference.status ?? ""}`,
      `url=${scopeReference.browserUrl}`,
      `issuesIncluded=${scopeReference.issueKeys.length}`,
      `issuesTotal=${scopeReference.totalIssueKeys}`,
      `issueKeys=${scopeReference.issueKeys.join(",")}`,
      "description:",
      scopeReference.description,
      "comments:",
      ...commentLines,
      "scope=This is a project or portfolio container. Use it to understand why the listed Tracker tasks belong to one product initiative. Concrete QA findings must still be grounded in task or documentation evidence IDs.",
    ].join("\n");
  }

  private documentationBindingHeader(
    binding: FormatSourceContextInput["documentationBindings"][number],
  ): string {
    const { documentation } = binding;

    return [
      SOURCE_CONTEXT_TRACKER_DOCUMENTATION_BINDING_SECTION,
      `sourceId=${documentation.sourceId}`,
      `trackerSourceId=${binding.trackerSourceId}`,
      `trackerKey=${binding.trackerKey}`,
      `trackerReference=${binding.trackerReference}`,
      `sourceKind=${binding.sourceKind}`,
      `url=${documentation.finalUrl}`,
      `contentType=${documentation.contentType}`,
      SOURCE_CONTEXT_DOCUMENTATION_SCOPE_LINE,
    ].join("\n");
  }

  private trackerHeader(
    task: FormatSourceContextInput["trackerTasks"][number],
  ): string {
    const relationLines = task.links.map(
      (relation) => `${relation.relation}:${relation.key}`,
    );

    return [
      SOURCE_CONTEXT_TRACKER_TASK_SECTION,
      `sourceId=${task.sourceId}`,
      `key=${task.key}`,
      `title=${task.title}`,
      `status=${task.status ?? ""}`,
      `priority=${task.priority ?? ""}`,
      `type=${task.issueType ?? ""}`,
      `tags=${task.tags.join(",")}`,
      `parent=${task.parentKey ?? ""}`,
      `epic=${task.epicKey ?? ""}`,
      `relations=${relationLines.join(",")}`,
      `historySignals=${task.historySignals.length}`,
    ].join("\n");
  }

  private sourceEvidenceBlocks(
    sourceId: string,
    segmentsBySourceId: ReadonlyMap<string, readonly SourceEvidenceSegment[]>,
  ): readonly string[] {
    return (segmentsBySourceId.get(sourceId) ?? []).map((segment) =>
      this.evidenceBlock(segment),
    );
  }

  private evidenceBlock(segment: SourceEvidenceSegment): string {
    return [
      SOURCE_CONTEXT_EVIDENCE_SEGMENT_SECTION,
      `evidenceId=${segment.evidenceId}`,
      `sourceId=${segment.sourceId}`,
      `sourceKind=${segment.sourceKind}`,
      `evidenceKind=${segment.evidenceKind}`,
      `evidenceRole=${classifySourceEvidenceRole(segment)}`,
      `label=${segment.label}`,
      "text:",
      segment.quote,
    ].join("\n");
  }

  private groupSegmentsBySourceId(
    segments: readonly SourceEvidenceSegment[],
  ): ReadonlyMap<string, readonly SourceEvidenceSegment[]> {
    const grouped = new Map<string, SourceEvidenceSegment[]>();

    for (const segment of segments) {
      for (const sourceId of this.sourceIdBuckets(segment.sourceId)) {
        this.addSegment(grouped, sourceId, segment);
      }
    }

    return grouped;
  }

  private sourceIdBuckets(sourceId: string): readonly string[] {
    const buckets = [sourceId];
    let candidate = sourceId;

    while (candidate.includes(":")) {
      candidate = candidate.slice(0, candidate.lastIndexOf(":"));
      buckets.push(candidate);
    }

    return [...new Set(buckets)];
  }

  private addSegment(
    grouped: Map<string, SourceEvidenceSegment[]>,
    sourceId: string,
    segment: SourceEvidenceSegment,
  ): void {
    const bucket = grouped.get(sourceId);

    if (bucket) {
      if (!bucket.some((item) => item.evidenceId === segment.evidenceId)) {
        bucket.push(segment);
      }
      return;
    }

    grouped.set(sourceId, [segment]);
  }

  private normalizeMaxChars(value: number): number {
    if (!Number.isFinite(value) || value <= 0) {
      return 0;
    }

    return Math.floor(value);
  }

  private groupDocumentationByTrackerSourceId(
    bindings: FormatSourceContextInput["documentationBindings"],
  ): ReadonlyMap<string, readonly FormatSourceContextInput["documentationBindings"][number][]> {
    const grouped = new Map<string, FormatSourceContextInput["documentationBindings"][number][]>();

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
}
