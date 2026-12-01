import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../../shared/config/services/app-config/app-config.service";
import {
  SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
  SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
  SOURCE_CONTEXT_WARNING_MESSAGE_OVERSIZED_SOURCE_DEGRADED,
} from "../../../../../context/constants/source-context/source-context.constants";
import { SourceContextFormatterService } from "../../../../../context/services/source-context-formatter/source-context-formatter.service";
import type { SourceContext } from "../../../../../context/types/source-context/model/source-context.types";

const TEST_CASES_EVIDENCE_CHUNK_CONTEXT_HARD_CAP_CHARS = 80_000;
const TEST_CASES_EVIDENCE_CHUNK_SEGMENT_HARD_CAP = 36;

@Injectable()
export class TestCasesEvidenceChunkerService {
  constructor(
    private readonly config: AppConfigService,
    private readonly formatter: SourceContextFormatterService,
  ) {}

  split(context: SourceContext): readonly SourceContext[] {
    if (context.evidenceSegments.length <= 1) {
      return [this.markOversizedSourceDegraded(context)];
    }

    return this.groupEvidenceSegments(context).map((evidenceSegments, index) =>
      this.createEvidenceChunkContext(context, evidenceSegments, index + 1),
    );
  }


  private markOversizedSourceDegraded(context: SourceContext): SourceContext {
    if (
      !context.warnings.some(
        (warning) => warning.code === SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
      ) ||
      context.warnings.some(
        (warning) =>
          warning.code === SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
      )
    ) {
      return context;
    }

    return {
      ...context,
      warnings: [
        ...context.warnings,
        {
          code: SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
          message: SOURCE_CONTEXT_WARNING_MESSAGE_OVERSIZED_SOURCE_DEGRADED,
          sourceId: context.sourceIndex.usedSourceIds[0],
        },
      ],
    };
  }

  private groupEvidenceSegments(
    context: SourceContext,
  ): readonly SourceContext["evidenceSegments"][] {
    const groups: SourceContext["evidenceSegments"][] = [];
    let current: SourceContext["evidenceSegments"][number][] = [];
    let currentChars = 0;
    const maxSegments = this.maxEvidenceSegmentsPerChunk();
    const maxChars = Math.max(
      20_000,
      Math.floor(this.maxSourceContextChars() * 0.72),
    );

    for (const segment of context.evidenceSegments) {
      const segmentChars = segment.quote.length + segment.label.length + 160;
      const shouldStartNext =
        current.length > 0 &&
        (current.length >= maxSegments || currentChars + segmentChars > maxChars);

      if (shouldStartNext) {
        groups.push(current);
        current = [];
        currentChars = 0;
      }

      current.push(segment);
      currentChars += segmentChars;
    }

    if (current.length > 0) {
      groups.push(current);
    }

    return groups;
  }

  private createEvidenceChunkContext(
    base: SourceContext,
    evidenceSegments: SourceContext["evidenceSegments"],
    chunkIndex: number,
  ): SourceContext {
    const evidenceSourceIds = new Set(
      evidenceSegments.map((segment) => segment.sourceId),
    );
    const trackerTasks = base.trackerTasks.filter((task) =>
      this.sourceSetContainsOrExtends(evidenceSourceIds, task.sourceId),
    );
    const documentationBindings = base.documentationBindings.filter(
      (binding) =>
        evidenceSourceIds.has(binding.documentation.sourceId) ||
        evidenceSourceIds.has(binding.trackerSourceId),
    );
    const fallbackTasks =
      trackerTasks.length > 0 ? trackerTasks : base.trackerTasks.slice(0, 1);
    const formatted = this.formatter.format({
      documentationBindings,
      scopeReferences: base.trackerScopeReferences,
      trackerTasks: fallbackTasks,
      evidenceSegments,
      maxChars: this.config.testCases.chunkMaxSourceContextChars,
    });
    const baseWarnings = this.reformattedWarnings(base);
    const sourceIds = new Set<string>([
      ...fallbackTasks.map((task) => task.sourceId),
      ...documentationBindings.map((binding) => binding.documentation.sourceId),
      ...evidenceSourceIds,
    ]);

    return {
      ...base,
      documentationBindings,
      trackerTasks: fallbackTasks,
      evidenceSegments,
      sourceIndex: {
        primarySourceIds: this.unique([...evidenceSourceIds]),
        usedSourceIds: this.unique([...sourceIds]),
      },
      aiContextText: formatted.text,
      warnings: formatted.wasTruncated
        ? [
            ...baseWarnings,
            {
              code: SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
              message: `Test cases evidence chunk ${chunkIndex} was truncated by chunk context limit`,
            },
          ]
        : baseWarnings,
      assembledAt: new Date().toISOString(),
    };
  }

  private reformattedWarnings(context: SourceContext): SourceContext["warnings"] {
    return context.warnings.filter(
      (warning) => warning.code !== SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
    );
  }

  private unique(values: Iterable<string>): readonly string[] {
    return [...new Set(values)];
  }


  private maxSourceContextChars(): number {
    return Math.max(20_000, Math.min(
      this.config.testCases.chunkMaxSourceContextChars,
      TEST_CASES_EVIDENCE_CHUNK_CONTEXT_HARD_CAP_CHARS,
    ));
  }

  private maxEvidenceSegmentsPerChunk(): number {
    return Math.max(1, Math.min(
      this.config.testCases.chunkMaxEvidenceSegments,
      TEST_CASES_EVIDENCE_CHUNK_SEGMENT_HARD_CAP,
    ));
  }

  private sourceSetContainsOrExtends(
    sourceIds: ReadonlySet<string>,
    parentSourceId: string,
  ): boolean {
    if (sourceIds.has(parentSourceId)) return true;

    for (const sourceId of sourceIds) {
      if (sourceId.startsWith(`${parentSourceId}:`)) {
        return true;
      }
    }

    return false;
  }
}
