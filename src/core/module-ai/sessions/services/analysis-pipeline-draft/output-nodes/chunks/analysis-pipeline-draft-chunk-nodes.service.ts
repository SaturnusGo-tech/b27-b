import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../../shared/config/services/app-config/app-config.service";
import type { TrackerIssueSnapshot } from "../../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import { AnalysisMode } from "../../../../types/analysis-mode/analysis-mode";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";

const MAX_VISIBLE_CHUNK_NODES = 12;

type DocumentationBindingPreview = Readonly<{ documentationUrl: string }>;

type ChunkNodeBuildInput = Readonly<{
  tasks: readonly TrackerIssueSnapshot[];
  documentationBindings: readonly DocumentationBindingPreview[];
  mode: AnalysisMode;
  parentId: string;
  testCasesParentId?: string;
}>;

type ChunkParentMap = Readonly<{
  reviewParentIds: readonly string[];
  testCasesParentIds: readonly string[];
}>;

type ChunkPlanKind = "review" | "test-cases";

type ChunkPlan = Readonly<{
  kind: ChunkPlanKind;
  label: string;
  chunkLabel: string;
  sourceCount: number;
  chunkCount: number;
  maxSources: number;
  minSourceCount: number;
  maxContextChars: number;
  enabled: boolean;
  reason: string;
}>;

@Injectable()
export class AnalysisPipelineDraftChunkNodesService {
  public constructor(private readonly config: AppConfigService) {}

  public addChunkNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: ChunkNodeBuildInput,
  ): ChunkParentMap {
    return {
      reviewParentIds: this.addPlanIfNeeded(
        nodes,
        edges,
        this.reviewPlan(input),
        input.parentId,
      ),
      testCasesParentIds: this.addPlanIfNeeded(
        nodes,
        edges,
        this.testCasesPlan(input),
        input.testCasesParentId ?? input.parentId,
      ),
    };
  }

  private addPlanIfNeeded(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    plan: ChunkPlan | null,
    parentId: string,
  ): readonly string[] {
    if (!plan) {
      return [parentId];
    }

    const planId = `${this.streamKind(plan.kind)}-chunk-manifest`;
    nodes.push({
      id: planId,
      kind: "artifact",
      tone: "amber",
      label: "Chunk manifest prepared",
      subtitle: `${plan.label} · ${this.planSubtitle(plan)}`,
      x: 0,
      y: 0,
    });
    edges.push({
      id: `${parentId}->${planId}`,
      from: parentId,
      to: planId,
      label: "manifest",
    });

    return this.addChunkItems(nodes, edges, plan, planId);
  }

  private addChunkItems(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    plan: ChunkPlan,
    planId: string,
  ): readonly string[] {
    const visibleCount = Math.min(plan.chunkCount, MAX_VISIBLE_CHUNK_NODES);
    const parentIds: string[] = [];

    for (let index = 0; index < visibleCount; index += 1) {
      const chunkId = `${this.streamKind(plan.kind)}-chunk-${index + 1}`;
      nodes.push({
        id: chunkId,
        kind: "artifact",
        tone: plan.kind === "review" ? "blue" : "green",
        label: `${plan.chunkLabel} worker ${index + 1}/${plan.chunkCount}`,
        subtitle: `${this.chunkSubtitle(plan, index)} · model pool worker`,
        x: 0,
        y: 0,
      });
      edges.push({
        id: `${planId}->${chunkId}`,
        from: planId,
        to: chunkId,
        label: null,
      });
      parentIds.push(chunkId);
    }

    if (plan.chunkCount > visibleCount) {
      const overflowId = `${this.streamKind(plan.kind)}-chunk-overflow`;
      nodes.push({
        id: overflowId,
        kind: "artifact",
        tone: "neutral",
        label: `Ещё чанков: ${plan.chunkCount - visibleCount}`,
        subtitle: `Полный план содержит ${plan.chunkCount} чанков · клиент показывает первые ${visibleCount}`,
        x: 0,
        y: 0,
      });
      edges.push({
        id: `${planId}->${overflowId}`,
        from: planId,
        to: overflowId,
        label: null,
      });
      parentIds.push(overflowId);
    }

    return parentIds.length > 0 ? parentIds : [planId];
  }

  private streamKind(kind: ChunkPlanKind): "requirements_review" | "test_cases" {
    return kind === "review" ? "requirements_review" : "test_cases";
  }

  private reviewPlan(input: ChunkNodeBuildInput): ChunkPlan | null {
    if (input.mode === AnalysisMode.TestCasesOnly) {
      return null;
    }

    const sourceCount = this.sourceCount(input);
    const chunkCount = this.resolveChunkCount({
      enabled: this.config.requirementsReview.chunkingEnabled,
      sourceCount,
      minSourceCount: this.config.requirementsReview.chunkMinSourceCount,
      maxSources: this.config.requirementsReview.chunkMaxSources,
      fallbackReason: "малый scope пойдёт одним проходом",
    });

    return {
      kind: "review",
      label: "Чанки ревью требований",
      chunkLabel: "Ревью · чанк",
      sourceCount,
      chunkCount,
      maxSources: this.config.requirementsReview.chunkMaxSources,
      minSourceCount: this.config.requirementsReview.chunkMinSourceCount,
      maxContextChars: this.config.requirementsReview.chunkMaxSourceContextChars,
      enabled: this.config.requirementsReview.chunkingEnabled,
      reason: this.reason(
        this.config.requirementsReview.chunkingEnabled,
        sourceCount,
        this.config.requirementsReview.chunkMinSourceCount,
      ),
    };
  }

  private testCasesPlan(input: ChunkNodeBuildInput): ChunkPlan | null {
    if (input.mode === AnalysisMode.RequirementsReview) {
      return null;
    }

    const sourceCount = this.sourceCount(input);
    const sourceChunkCount = this.resolveChunkCount({
      enabled: this.config.testCases.chunkingEnabled,
      sourceCount,
      minSourceCount: this.config.testCases.chunkMinSourceCount,
      maxSources: this.config.testCases.chunkMaxSources,
      fallbackReason: "малый scope пойдёт одним проходом",
    });
    const evidenceChunkCount = this.estimatedEvidenceChunkCount(input);

    return {
      kind: "test-cases",
      label: "Чанки тест-кейсов",
      chunkLabel: "Тест-кейсы · чанк",
      sourceCount,
      chunkCount: Math.max(sourceChunkCount, evidenceChunkCount),
      maxSources: this.config.testCases.chunkMaxSources,
      minSourceCount: this.config.testCases.chunkMinSourceCount,
      maxContextChars: this.config.testCases.chunkMaxSourceContextChars,
      enabled: this.config.testCases.chunkingEnabled,
      reason:
        evidenceChunkCount > sourceChunkCount
          ? `много evidence-сегментов, минимум ${evidenceChunkCount} чанков`
          : this.reason(
              this.config.testCases.chunkingEnabled,
              sourceCount,
              this.config.testCases.chunkMinSourceCount,
            ),
    };
  }

  private resolveChunkCount(input: Readonly<{
    enabled: boolean;
    sourceCount: number;
    minSourceCount: number;
    maxSources: number;
    fallbackReason: string;
  }>): number {
    if (!input.enabled || input.sourceCount < input.minSourceCount) {
      return 1;
    }

    return Math.max(1, Math.ceil(input.sourceCount / input.maxSources));
  }

  private estimatedEvidenceChunkCount(input: ChunkNodeBuildInput): number {
    if (!this.config.testCases.chunkingEnabled) {
      return 1;
    }

    const evidenceSegments =
      input.tasks.reduce(
        (sum, task) =>
          sum +
          2 +
          (task.tags.length > 0 ? 1 : 0) +
          (task.description.trim() ? 1 : 0) +
          task.comments.length +
          task.historySignals.length,
        0,
      ) + input.documentationBindings.length;

    return Math.max(
      1,
      Math.ceil(evidenceSegments / this.config.testCases.chunkMaxEvidenceSegments),
    );
  }

  private sourceCount(input: ChunkNodeBuildInput): number {
    return input.tasks.length + input.documentationBindings.length;
  }

  private reason(
    enabled: boolean,
    sourceCount: number,
    minSourceCount: number,
  ): string {
    if (!enabled) {
      return "чанкинг выключен в env";
    }
    if (sourceCount < minSourceCount) {
      return `чанкинг включится от ${minSourceCount} источников`;
    }
    return "scope будет разбит перед вызовом модели";
  }

  private planSubtitle(plan: ChunkPlan): string {
    return [
      `источников: ${plan.sourceCount}`,
      `чанков: ${plan.chunkCount}`,
      `до ${plan.maxSources} источников/чанк`,
      `лимит ${plan.maxContextChars} знаков`,
      plan.reason,
    ].join(" · ");
  }

  private chunkSubtitle(plan: ChunkPlan, index: number): string {
    const from = index * plan.maxSources + 1;
    const to = Math.min(plan.sourceCount, (index + 1) * plan.maxSources);
    const sourceRange =
      plan.sourceCount > 0
        ? `источники ${from}-${to} из ${plan.sourceCount}`
        : "источников нет";

    return `${sourceRange} · ${plan.enabled ? "policy chunking" : "без разбиения"}`;
  }
}
