import { Injectable } from "@nestjs/common";

import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";

export type PipelineDraftTaskRelations = Readonly<{
  depthByTask: ReadonlyMap<string, number>;
  orderedTaskIds: readonly string[];
  sourceIdsByTask: ReadonlyMap<string, readonly string[]>;
}>;

@Injectable()
export class AnalysisPipelineDraftLayoutRelationsService {
  resolve(
    nodes: readonly AnalysisPipelineDraftNode[],
    edges: readonly AnalysisPipelineDraftEdge[],
  ): PipelineDraftTaskRelations {
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const taskIds = nodes
      .filter((node) => node.kind === "tracker")
      .map((node) => node.id);
    const sourceIdsByTask = this.sourceIdsByTask(edges, nodeById);

    return {
      depthByTask: this.depthByTask(taskIds, edges),
      orderedTaskIds: this.orderedTaskIds(taskIds, edges),
      sourceIdsByTask,
    };
  }

  private sourceIdsByTask(
    edges: readonly AnalysisPipelineDraftEdge[],
    nodeById: ReadonlyMap<string, AnalysisPipelineDraftNode>,
  ): Map<string, string[]> {
    const result = new Map<string, string[]>();

    for (const edge of edges) {
      const from = nodeById.get(edge.from);
      const to = nodeById.get(edge.to);

      if (from?.kind !== "tracker" || !to || to.kind === "tracker") continue;
      if (!["comment", "attachment", "image", "history"].includes(to.kind)) {
        continue;
      }

      const list = result.get(edge.from) ?? [];
      list.push(edge.to);
      result.set(edge.from, list);
    }

    for (const list of result.values()) {
      list.sort((a, b) => this.sourceWeight(a) - this.sourceWeight(b));
    }

    return result;
  }

  private depthByTask(
    taskIds: readonly string[],
    edges: readonly AnalysisPipelineDraftEdge[],
  ): Map<string, number> {
    const taskSet = new Set(taskIds);
    const depth = new Map<string, number>();
    const children = this.childrenByTask(taskSet, edges);
    const queue = this.rootTaskIds(taskIds, edges).map((id) => ({
      id,
      depth: 0,
    }));

    while (queue.length > 0) {
      const item = queue.shift();
      if (!item || depth.has(item.id)) continue;
      depth.set(item.id, item.depth);
      for (const childId of children.get(item.id) ?? []) {
        queue.push({ id: childId, depth: item.depth + 1 });
      }
    }

    for (const taskId of taskIds) {
      if (!depth.has(taskId)) depth.set(taskId, 1);
    }

    return depth;
  }

  private orderedTaskIds(
    taskIds: readonly string[],
    edges: readonly AnalysisPipelineDraftEdge[],
  ): string[] {
    const taskSet = new Set(taskIds);
    const children = this.childrenByTask(taskSet, edges);
    const result: string[] = [];
    const visit = (taskId: string): void => {
      if (result.includes(taskId)) return;
      result.push(taskId);
      for (const childId of children.get(taskId) ?? []) visit(childId);
    };

    for (const rootId of this.rootTaskIds(taskIds, edges)) visit(rootId);
    for (const taskId of taskIds) visit(taskId);

    return result;
  }

  private childrenByTask(
    taskSet: ReadonlySet<string>,
    edges: readonly AnalysisPipelineDraftEdge[],
  ): Map<string, string[]> {
    const result = new Map<string, string[]>();

    for (const edge of edges) {
      if (!taskSet.has(edge.from) || !taskSet.has(edge.to)) continue;
      const list = result.get(edge.from) ?? [];
      list.push(edge.to);
      result.set(edge.from, list);
    }

    return result;
  }

  private rootTaskIds(
    taskIds: readonly string[],
    edges: readonly AnalysisPipelineDraftEdge[],
  ): string[] {
    const roots = taskIds.filter((id) =>
      edges.some((edge) => edge.from === "start" && edge.to === id),
    );

    return roots.length > 0 ? roots : taskIds.slice(0, 1);
  }

  private sourceWeight(id: string): number {
    if (id.startsWith("comments-")) return 1;
    if (id.startsWith("attachments-")) return 2;
    if (id.startsWith("images-")) return 3;
    if (id.startsWith("history-")) return 4;
    return 5;
  }
}
