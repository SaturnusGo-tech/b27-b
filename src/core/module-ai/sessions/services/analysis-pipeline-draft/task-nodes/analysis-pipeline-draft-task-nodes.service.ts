import { Injectable } from "@nestjs/common";

import type {
  TrackerIssueSnapshot,
  TrackerRelationKind,
} from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import { AnalysisPipelineDraftSourceNodesService } from "../source-nodes/analysis-pipeline-draft-source-nodes.service";

type TaskNodeBuildResult = Readonly<{
  taskNodeIds: string[];
  sourceNodeIds: string[];
}>;

@Injectable()
export class AnalysisPipelineDraftTaskNodesService {
  constructor(
    private readonly sourceNodes: AnalysisPipelineDraftSourceNodesService,
  ) {}

  addTaskNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    tasks: readonly TrackerIssueSnapshot[],
    rootKeys: ReadonlySet<string>,
  ): TaskNodeBuildResult {
    const taskNodeIds: string[] = [];
    const sourceNodeIds: string[] = [];

    for (const row of this.createTaskRows(tasks, rootKeys)) {
      const taskNodeId = `task-${row.task.key}`;
      taskNodeIds.push(taskNodeId);
      nodes.push({
        id: taskNodeId,
        label: row.task.key,
        subtitle: this.taskSubtitle(row.task, row.isRoot),
        x: row.x,
        y: row.y,
        kind: "tracker",
        tone: row.isRoot ? "blue" : "neutral",
      });
      this.connectTask(edges, tasks, row.task, row.isRoot);
      sourceNodeIds.push(
        ...this.sourceNodes.addTaskSourceNodes(
          nodes,
          edges,
          row.task,
          row.x + 330,
          row.y,
        ),
      );
    }

    return { taskNodeIds, sourceNodeIds };
  }

  private createTaskRows(
    tasks: readonly TrackerIssueSnapshot[],
    rootKeys: ReadonlySet<string>,
  ): Array<Readonly<{
    task: TrackerIssueSnapshot;
    x: number;
    y: number;
    isRoot: boolean;
  }>> {
    const rootTasks = tasks.filter((task) => rootKeys.has(task.key));
    const secondaryTasks = tasks.filter((task) => !rootKeys.has(task.key));

    return [
      ...rootTasks.map((task, index) => ({
        task,
        x: 430,
        y: 140 + index * 180,
        isRoot: true,
      })),
      ...secondaryTasks.map((task, index) => ({
        task,
        x: 760,
        y: 80 + index * 170,
        isRoot: false,
      })),
    ];
  }

  private connectTask(
    edges: AnalysisPipelineDraftEdge[],
    tasks: readonly TrackerIssueSnapshot[],
    task: TrackerIssueSnapshot,
    isRoot: boolean,
  ): void {
    const hasTask = (key: string): boolean => tasks.some((item) => item.key === key);

    if (isRoot) {
      this.pushEdge(edges, "start", `task-${task.key}`, "root");
      return;
    }
    if (task.parentKey && hasTask(task.parentKey)) {
      this.pushEdge(edges, `task-${task.parentKey}`, `task-${task.key}`, "child");
      return;
    }
    if (task.epicKey && hasTask(task.epicKey)) {
      this.pushEdge(edges, `task-${task.epicKey}`, `task-${task.key}`, "epic");
      return;
    }
    const inbound = this.findInboundRelation(tasks, task.key);
    if (inbound) {
      this.pushEdge(
        edges,
        `task-${inbound.fromKey}`,
        `task-${task.key}`,
        inbound.relation,
      );
      return;
    }

    this.pushEdge(edges, "start", `task-${task.key}`, "linked");
  }

  private findInboundRelation(
    tasks: readonly TrackerIssueSnapshot[],
    key: string,
  ): Readonly<{ fromKey: string; relation: TrackerRelationKind }> | null {
    const targetKey = key.toUpperCase();

    for (const task of tasks) {
      if (task.key.toUpperCase() === targetKey) continue;
      for (const link of task.links) {
        if (link.key.toUpperCase() !== targetKey) continue;
        return { fromKey: task.key, relation: link.relation };
      }
    }

    return null;
  }

  private pushEdge(
    edges: AnalysisPipelineDraftEdge[],
    from: string,
    to: string,
    label: string | null,
  ): void {
    edges.push({ id: `${from}->${to}`, from, to, label });
  }

  private taskSubtitle(task: TrackerIssueSnapshot, isRoot: boolean): string {
    const title = task.title || "Без названия";
    const status = task.status ? ` · ${task.status}` : "";
    const prefix = isRoot ? "Root" : "Scope";

    return `${prefix}${status} · ${title}`;
  }
}
