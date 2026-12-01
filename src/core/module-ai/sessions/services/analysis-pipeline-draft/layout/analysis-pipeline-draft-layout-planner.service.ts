import { Injectable } from "@nestjs/common";

import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import * as Layout from "./constants/analysis-pipeline-draft-layout.constants";
import {
  AnalysisPipelineDraftLayoutLanesService,
  type PipelineDraftTaskLayoutRow,
} from "./lanes/analysis-pipeline-draft-layout-lanes.service";
import { AnalysisPipelineDraftLayoutRelationsService } from "./relations/analysis-pipeline-draft-layout-relations.service";

@Injectable()
export class AnalysisPipelineDraftLayoutPlannerService {
  constructor(
    private readonly relations: AnalysisPipelineDraftLayoutRelationsService,
    private readonly lanes: AnalysisPipelineDraftLayoutLanesService,
  ) {}

  plan(
    nodes: readonly AnalysisPipelineDraftNode[],
    edges: readonly AnalysisPipelineDraftEdge[],
  ): AnalysisPipelineDraftNode[] {
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const relations = this.relations.resolve(nodes, edges);
    const denseMode = this.isDenseGraph(nodes, edges);
    const taskRows = this.lanes.createRows(
      relations.orderedTaskIds,
      relations.depthByTask,
      relations.sourceIdsByTask,
      {
        decorativeOffsetsEnabled: !denseMode,
        maxTaskLanes: denseMode
          ? Layout.PIPELINE_DRAFT_DENSE_MAX_TASK_LANES
          : Layout.PIPELINE_DRAFT_MAX_TASK_LANES,
      },
    );
    const centerY = this.centerY(taskRows);
    const processX = this.processX(taskRows);
    const positions = new Map<string, Readonly<{ x: number; y: number }>>();

    this.placeIfExists(positions, nodeById, "start", 120, centerY);
    this.placeTaskRows(
      positions,
      relations.orderedTaskIds,
      taskRows,
      !denseMode,
    );
    this.placeProcessNodes(positions, nodeById, processX, centerY);
    this.placeStack(
      positions,
      this.idsByPrefix(nodes, "tool-"),
      processX + Layout.PIPELINE_DRAFT_TOOL_GAP_X,
      centerY,
      !denseMode,
    );
    this.placeStack(
      positions,
      this.idsByPrefix(nodes, "model-"),
      processX + Layout.PIPELINE_DRAFT_MODEL_GAP_X,
      centerY,
      !denseMode,
    );
    this.placeStack(
      positions,
      this.idsByPrefix(nodes, "knowledge-"),
      processX + Layout.PIPELINE_DRAFT_KNOWLEDGE_GAP_X,
      centerY,
      !denseMode,
    );
    this.placeStack(
      positions,
      this.idsByPrefix(nodes, "chunk-"),
      processX + Layout.PIPELINE_DRAFT_CHUNK_GAP_X,
      centerY,
      !denseMode,
    );
    this.placeStack(
      positions,
      this.idsByKindExceptPrefix(nodes, "artifact", "chunk-"),
      processX + Layout.PIPELINE_DRAFT_ARTIFACT_GAP_X,
      centerY,
      !denseMode,
    );
    this.placeStack(
      positions,
      this.idsByKind(nodes, "publication"),
      processX + Layout.PIPELINE_DRAFT_PUBLICATION_GAP_X,
      centerY,
      !denseMode,
    );
    this.placeIfExists(
      positions,
      nodeById,
      "ready",
      processX + Layout.PIPELINE_DRAFT_READY_GAP_X,
      centerY,
    );

    return nodes.map((node) => {
      const position = positions.get(node.id);
      return position ? { ...node, ...position } : node;
    });
  }

  private placeTaskRows(
    positions: Map<string, Readonly<{ x: number; y: number }>>,
    orderedTaskIds: readonly string[],
    rows: ReadonlyMap<string, PipelineDraftTaskLayoutRow>,
    decorativeOffsetsEnabled: boolean,
  ): void {
    for (const taskId of orderedTaskIds) {
      const row = rows.get(taskId);
      if (!row) continue;
      positions.set(taskId, {
        x: row.taskX,
        y: row.centerY - Layout.PIPELINE_DRAFT_NODE_HEIGHT / 2,
      });
      this.placeSources(
        positions,
        row.sourceIds,
        row.sourceX,
        row.centerY,
        decorativeOffsetsEnabled,
      );
    }
  }

  private placeProcessNodes(
    positions: Map<string, Readonly<{ x: number; y: number }>>,
    nodeById: ReadonlyMap<string, AnalysisPipelineDraftNode>,
    processX: number,
    centerY: number,
  ): void {
    this.placeIfExists(positions, nodeById, "context", processX, centerY);
    this.placeIfExists(
      positions,
      nodeById,
      "browser",
      processX + Layout.PIPELINE_DRAFT_PROCESS_STEP_X,
      centerY,
    );
    this.placeIfExists(
      positions,
      nodeById,
      "agent",
      processX + Layout.PIPELINE_DRAFT_PROCESS_STEP_X * 2,
      centerY,
    );
  }

  private centerY(rows: ReadonlyMap<string, PipelineDraftTaskLayoutRow>): number {
    const centers = [...rows.values()].map((row) => row.centerY);
    return centers.length > 0
      ? (Math.min(...centers) + Math.max(...centers)) / 2
      : 260;
  }

  private processX(
    rows: ReadonlyMap<string, PipelineDraftTaskLayoutRow>,
  ): number {
    const rightmostInputX = Math.max(
      Layout.PIPELINE_DRAFT_ROOT_X,
      ...[...rows.values()].map((row) =>
        row.sourceIds.length > 0 ? row.sourceX : row.taskX,
      ),
    );

    return rightmostInputX + Layout.PIPELINE_DRAFT_PROCESS_GAP_X;
  }

  private placeSources(
    positions: Map<string, Readonly<{ x: number; y: number }>>,
    sourceIds: readonly string[],
    x: number,
    centerY: number,
    decorativeOffsetsEnabled: boolean,
  ): void {
    sourceIds.forEach((id, index) => {
      const y =
        centerY +
        (index - (sourceIds.length - 1) / 2) * Layout.PIPELINE_DRAFT_SOURCE_GAP;
      positions.set(id, {
        x: x + this.sourceFanOffset(
          index,
          sourceIds.length,
          decorativeOffsetsEnabled,
        ),
        y: y - Layout.PIPELINE_DRAFT_NODE_HEIGHT / 2,
      });
    });
  }

  private placeStack(
    positions: Map<string, Readonly<{ x: number; y: number }>>,
    ids: readonly string[],
    x: number,
    centerY: number,
    decorativeOffsetsEnabled: boolean,
  ): void {
    ids.forEach((id, index) => {
      const y =
        centerY +
        (index - (ids.length - 1) / 2) * Layout.PIPELINE_DRAFT_STACK_GAP;
      positions.set(id, {
        x: x + this.stackStaggerOffset(index, ids.length, decorativeOffsetsEnabled),
        y: y - Layout.PIPELINE_DRAFT_NODE_HEIGHT / 2,
      });
    });
  }

  private placeIfExists(
    positions: Map<string, Readonly<{ x: number; y: number }>>,
    nodeById: ReadonlyMap<string, AnalysisPipelineDraftNode>,
    id: string,
    x: number,
    centerY: number,
  ): void {
    if (nodeById.has(id)) {
      positions.set(id, { x, y: centerY - Layout.PIPELINE_DRAFT_NODE_HEIGHT / 2 });
    }
  }

  private idsByKind(
    nodes: readonly AnalysisPipelineDraftNode[],
    kind: AnalysisPipelineDraftNode["kind"],
  ): string[] {
    return nodes.filter((node) => node.kind === kind).map((node) => node.id);
  }

  private idsByPrefix(
    nodes: readonly AnalysisPipelineDraftNode[],
    prefix: string,
  ): string[] {
    return nodes.filter((node) => node.id.startsWith(prefix)).map((node) => node.id);
  }

  private idsByKindExceptPrefix(
    nodes: readonly AnalysisPipelineDraftNode[],
    kind: AnalysisPipelineDraftNode["kind"],
    prefix: string,
  ): string[] {
    return nodes
      .filter((node) => node.kind === kind && !node.id.startsWith(prefix))
      .map((node) => node.id);
  }

  private sourceFanOffset(
    index: number,
    count: number,
    enabled: boolean,
  ): number {
    if (!enabled || count <= 1) return 0;
    const relative = index - (count - 1) / 2;
    const clamped = Math.max(-1.5, Math.min(1.5, relative));
    return Math.round(clamped * Layout.PIPELINE_DRAFT_SOURCE_FAN_X);
  }

  private stackStaggerOffset(
    index: number,
    count: number,
    enabled: boolean,
  ): number {
    if (!enabled || count <= 1) return 0;
    const pattern = [0, 1, -0.75, 0.55, -1, 0.35] as const;
    const multiplier = pattern[index % pattern.length] ?? 0;
    return Math.round(multiplier * Layout.PIPELINE_DRAFT_STACK_STAGGER_X);
  }

  private isDenseGraph(
    nodes: readonly AnalysisPipelineDraftNode[],
    edges: readonly AnalysisPipelineDraftEdge[],
  ): boolean {
    return (
      nodes.length >= Layout.PIPELINE_DRAFT_DENSE_NODE_THRESHOLD ||
      edges.length >= Layout.PIPELINE_DRAFT_DENSE_EDGE_THRESHOLD
    );
  }
}
