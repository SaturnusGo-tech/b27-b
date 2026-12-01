import { Injectable } from "@nestjs/common";

import { TrackerGraphTraversalService } from "../../../../module-tracker/acquisition/services/tracker-graph-traversal/tracker-graph-traversal.service";
import { TrackerReferenceNormalizerService } from "../../../../../sub-modules/sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service";
import { AnalysisMode } from "../../types/analysis-mode/analysis-mode";
import type { AnalysisPipelineDraft } from "../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import type { PreviewAnalysisPipelineDto } from "../../dto/preview-analysis-pipeline/preview-analysis-pipeline.dto";
import { AnalysisPipelineDraftGraphBuilderService } from "./graph/analysis-pipeline-draft-graph-builder.service";

@Injectable()
export class AnalysisPipelineDraftService {
  private sequence = Math.floor(Date.now() / 1000) % 10000;

  public constructor(
    private readonly trackerReferences: TrackerReferenceNormalizerService,
    private readonly trackerGraph: TrackerGraphTraversalService,
    private readonly graphBuilder: AnalysisPipelineDraftGraphBuilderService,
  ) {}

  async preview(dto: PreviewAnalysisPipelineDto): Promise<AnalysisPipelineDraft> {
    const pipelineId = this.resolvePipelineId(dto.pipelineId);
    const language = dto.language ?? "ru";
    const mode = dto.mode ?? AnalysisMode.RequirementsReviewAndTestCases;
    const documentationBindings = dto.documentationBindings ?? [];
    const normalizedReferences = this.trackerReferences.normalizeAll(
      (dto.trackerReferences ?? []).map((item) => ({
        reference: item.reference,
        includeChildTasks: item.includeChildTasks,
      })),
    );

    if (normalizedReferences.length === 0) {
      return this.emptyDraft(pipelineId, dto, mode, language);
    }

    const tracker = await this.trackerGraph.collect(
      normalizedReferences,
      async () => undefined,
    );
    const graph = this.graphBuilder.build({
      tasks: tracker.tasks,
      rootKeys: new Set([
        ...normalizedReferences
          .filter((reference) => reference.kind === "issue")
          .map((reference) => reference.key),
        ...tracker.scopeReferences.flatMap((scopeReference) =>
          scopeReference.issueKeys,
        ),
      ]),
      documentationBindings,
      mode,
      language,
      dto,
    });

    return this.toDraft(pipelineId, dto, mode, language, graph);
  }

  private emptyDraft(
    pipelineId: string,
    dto: PreviewAnalysisPipelineDto,
    mode: AnalysisMode,
    language: "ru" | "en",
  ): AnalysisPipelineDraft {
    return this.toDraft(
      pipelineId,
      dto,
      mode,
      language,
      { nodes: [], edges: [] },
    );
  }

  private toDraft(
    pipelineId: string,
    dto: PreviewAnalysisPipelineDto,
    mode: AnalysisMode,
    language: "ru" | "en",
    graph: Pick<AnalysisPipelineDraft, "nodes" | "edges">,
  ): AnalysisPipelineDraft {
    return {
      pipelineId,
      title: `${pipelineId} · рабочий процесс анализа`,
      status: "draft",
      nodes: graph.nodes,
      edges: graph.edges,
      summary: {
        trackerReferencesCount: dto.trackerReferences?.length ?? 0,
        documentationBindingsCount: dto.documentationBindings?.length ?? 0,
        mode,
        language,
        populateTrackerTask: dto.populateTrackerTask === true,
        publishTestCasesToTms: dto.publishTestCasesToTms === true,
        wikiWriteConsent: dto.wikiDocumentation?.writeConsent === true,
      },
    };
  }

  private resolvePipelineId(input: string | undefined): string {
    const normalized = input?.trim();
    if (normalized) return normalized;

    this.sequence += 1;
    return `SOVA-AGENT-${String(this.sequence).padStart(4, "0")}`;
  }
}
