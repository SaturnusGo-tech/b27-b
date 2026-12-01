import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import {
  SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
  SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
  SOURCE_CONTEXT_WARNING_MESSAGE_OVERSIZED_SOURCE_DEGRADED,
} from "../../../../context/constants/source-context/source-context.constants";
import { SourceContextFormatterService } from "../../../../context/services/source-context-formatter/source-context-formatter.service";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import { TestCasesEvidenceChunkerService } from "./evidence/test-cases-evidence-chunker.service";
import { TestCasesChunkTextDecoratorService } from "./text/test-cases-chunk-text-decorator.service";

const TEST_CASES_CHUNK_SOURCE_HARD_CAP = 12;
const TEST_CASES_CHUNK_CONTEXT_HARD_CAP_CHARS = 80_000;
const TEST_CASES_CHUNK_EVIDENCE_SEGMENT_HARD_CAP = 36;

@Injectable()
export class TestCasesContextChunkerService {
  constructor(
    private readonly config: AppConfigService,
    private readonly formatter: SourceContextFormatterService,
    private readonly evidenceChunker: TestCasesEvidenceChunkerService,
    private readonly textDecorator: TestCasesChunkTextDecoratorService,
  ) {}

  resolve(context: SourceContext): readonly SourceContext[] {
    if (!this.config.testCases.chunkingEnabled) {
      return [context];
    }

    const sourceCount = Math.max(
      context.sourceIndex.usedSourceIds.length,
      context.trackerTasks.length + context.documentationBindings.length,
    );
    const wasTruncated = context.warnings.some(
      (warning) => warning.code === SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
    );
    const oversized = this.isContextOversized(context);

    if (
      !wasTruncated &&
      !oversized &&
      sourceCount < this.config.testCases.chunkMinSourceCount
    ) {
      return [context];
    }

    return this.build(context);
  }

  private build(context: SourceContext): readonly SourceContext[] {
    const maxSources = this.maxSourcesPerChunk();
    const chunks: SourceContext[] = [];
    const consumedDocumentationSourceIds = new Set<string>();

    for (let offset = 0; offset < context.trackerTasks.length; offset += maxSources) {
      const tasks = context.trackerTasks.slice(offset, offset + maxSources);
      const taskSourceIds = new Set(tasks.map((task) => task.sourceId));
      const documentationBindings = context.documentationBindings.filter((binding) => {
        const selected = taskSourceIds.has(binding.trackerSourceId);
        if (selected) {
          consumedDocumentationSourceIds.add(binding.documentation.sourceId);
        }
        return selected;
      });

      chunks.push(
        this.createChunkContext(
          context,
          tasks,
          documentationBindings,
          chunks.length + 1,
        ),
      );
    }

    const orphanDocumentation = context.documentationBindings.filter(
      (binding) =>
        !consumedDocumentationSourceIds.has(binding.documentation.sourceId),
    );

    for (let offset = 0; offset < orphanDocumentation.length; offset += maxSources) {
      chunks.push(
        this.createChunkContext(
          context,
          [],
          orphanDocumentation.slice(offset, offset + maxSources),
          chunks.length + 1,
        ),
      );
    }

    const effectiveChunks = this.config.testCases.losslessEvidenceChunkingEnabled
      ? chunks.flatMap((chunk) => this.splitLosslessly(chunk))
      : chunks.map((chunk) => this.markIfOversizedOrTruncated(chunk));

    if (effectiveChunks.length > 1) {
      return this.textDecorator.decorate(context, effectiveChunks);
    }

    if (effectiveChunks.length === 1 && effectiveChunks[0] !== context) {
      return effectiveChunks;
    }

    if (this.isContextOversized(context) || this.hasTruncatedWarning(context)) {
      if (!this.config.testCases.losslessEvidenceChunkingEnabled) {
        return [this.markOversizedSourceDegraded(context)];
      }

      const evidenceChunks = this.splitLosslessly(context);
      return evidenceChunks.length > 1
        ? this.textDecorator.decorate(context, evidenceChunks)
        : effectiveChunks.length === 1
          ? effectiveChunks
          : [this.markOversizedSourceDegraded(context)];
    }

    return [context];
  }


  private markIfOversizedOrTruncated(context: SourceContext): SourceContext {
    return this.isContextOversized(context) || this.hasTruncatedWarning(context)
      ? this.markOversizedSourceDegraded(context)
      : context;
  }


  private splitLosslessly(context: SourceContext): readonly SourceContext[] {
    if (!this.isContextOversized(context) && !this.hasTruncatedWarning(context)) {
      return [context];
    }

    const evidenceChunks = this.evidenceChunker.split(context);
    if (evidenceChunks.length <= 1) {
      return [this.markOversizedSourceDegraded(context)];
    }

    return evidenceChunks.flatMap((chunk) => this.splitLosslessly(chunk));
  }

  private hasTruncatedWarning(context: SourceContext): boolean {
    return context.warnings.some(
      (warning) => warning.code === SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
    );
  }

  private markOversizedSourceDegraded(context: SourceContext): SourceContext {
    if (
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

  private reformattedWarnings(context: SourceContext): SourceContext["warnings"] {
    return context.warnings.filter(
      (warning) => warning.code !== SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
    );
  }

  private createChunkContext(
    base: SourceContext,
    trackerTasks: SourceContext["trackerTasks"],
    documentationBindings: SourceContext["documentationBindings"],
    chunkIndex: number,
  ): SourceContext {
    const sourceIds = new Set<string>([
      ...trackerTasks.map((task) => task.sourceId),
      ...documentationBindings.map((binding) => binding.documentation.sourceId),
    ]);
    const evidenceSegments = base.evidenceSegments.filter((segment) =>
      this.segmentBelongsToSources(segment.sourceId, sourceIds),
    );
    const formatted = this.formatter.format({
      documentationBindings,
      scopeReferences: base.trackerScopeReferences,
      trackerTasks,
      evidenceSegments,
      maxChars: this.config.testCases.chunkMaxSourceContextChars,
    });
    const baseWarnings = this.reformattedWarnings(base);

    return {
      ...base,
      documentationBindings,
      trackerTasks,
      evidenceSegments,
      sourceIndex: {
        primarySourceIds: this.unique(
          documentationBindings.length > 0
            ? documentationBindings.map((binding) => binding.documentation.sourceId)
            : trackerTasks.map((task) => task.sourceId),
        ),
        usedSourceIds: this.unique([...sourceIds]),
      },
      aiContextText: formatted.text,
      warnings: formatted.wasTruncated
        ? [
            ...baseWarnings,
            {
              code: SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
              message: `Test cases chunk ${chunkIndex} was truncated by chunk context limit`,
            },
          ]
        : baseWarnings,
      assembledAt: new Date().toISOString(),
    };
  }


  private maxSourcesPerChunk(): number {
    return Math.max(1, Math.min(
      this.config.testCases.chunkMaxSources,
      TEST_CASES_CHUNK_SOURCE_HARD_CAP,
    ));
  }

  private maxSourceContextChars(): number {
    return Math.max(20_000, Math.min(
      this.config.testCases.chunkMaxSourceContextChars,
      TEST_CASES_CHUNK_CONTEXT_HARD_CAP_CHARS,
    ));
  }

  private maxEvidenceSegmentsPerChunk(): number {
    return Math.max(1, Math.min(
      this.config.testCases.chunkMaxEvidenceSegments,
      TEST_CASES_CHUNK_EVIDENCE_SEGMENT_HARD_CAP,
    ));
  }

  private unique(values: Iterable<string>): readonly string[] {
    return [...new Set(values)];
  }

  private isContextOversized(context: SourceContext): boolean {
    return (
      context.aiContextText.length > this.maxSourceContextChars() ||
      context.evidenceSegments.length > this.maxEvidenceSegmentsPerChunk()
    );
  }

  private segmentBelongsToSources(
    segmentSourceId: string,
    sourceIds: ReadonlySet<string>,
  ): boolean {
    if (sourceIds.has(segmentSourceId)) return true;

    for (const sourceId of sourceIds) {
      if (segmentSourceId.startsWith(`${sourceId}:`)) {
        return true;
      }
    }

    return false;
  }
}
