import { Injectable } from "@nestjs/common";

import type { SourceContext } from "../../../../../context/types/source-context/model/source-context.types";

@Injectable()
export class TestCasesChunkTextDecoratorService {
  decorate(
    base: SourceContext,
    chunks: readonly SourceContext[],
  ): readonly SourceContext[] {
    const globalPrelude = this.globalPrelude(base, chunks.length);

    return chunks.map((context, index) => ({
      ...context,
      aiContextText: [
        "[TEST_CASES_CONTEXT_CHUNK]",
        `chunk=${index + 1}/${chunks.length}`,
        `trackerTasks=${context.trackerTasks.length}`,
        `documentationSources=${context.documentationBindings.length}`,
        `usedSources=${context.sourceIndex.usedSourceIds.length}`,
        "scope=Generate only the highest-value production-grade test cases for this chunk within TEST_CASES_GENERATION_BUDGET. A final SOVA merge will deduplicate and compact all chunks.",
        "rule=Use only sourceIds visible in this chunk. The global scope section is orientation, not a sourceId permission list.",
        "",
        globalPrelude,
        "",
        context.aiContextText,
      ].join("\n"),
    }));
  }

  private globalPrelude(base: SourceContext, chunksCount: number): string {
    const rootLikeTasks = base.trackerTasks
      .filter((task) => !task.parentKey || task.key === task.epicKey)
      .slice(0, 12);
    const fallbackTasks =
      rootLikeTasks.length > 0 ? rootLikeTasks : base.trackerTasks.slice(0, 12);
    const taskLines = fallbackTasks.map((task, index) =>
      [
        `${index + 1}. ${task.key}`,
        `sourceId=${task.sourceId}`,
        `title=${task.title}`,
        `type=${task.issueType ?? ""}`,
        `status=${task.status ?? ""}`,
        `tags=${task.tags.join(",")}`,
      ].join(" | "),
    );

    return [
      "[TEST_CASES_GLOBAL_SCOPE_ORIENTATION]",
      `totalChunks=${chunksCount}`,
      `totalTrackerTasks=${base.trackerTasks.length}`,
      `totalDocumentationSources=${base.documentationBindings.length}`,
      `totalEvidenceSegments=${base.evidenceSegments.length}`,
      "purpose=Keep product naming, root Epic intent and cross-chunk coverage consistent.",
      "ROOT_OR_PRODUCT_CANDIDATES:",
      ...taskLines,
    ].join("\n");
  }
}
