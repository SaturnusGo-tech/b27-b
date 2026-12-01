import { AnalysisPipelineDraftLayoutPlannerService } from "../../../services/analysis-pipeline-draft/layout/analysis-pipeline-draft-layout-planner.service";
import { AnalysisPipelineDraftLayoutLanesService } from "../../../services/analysis-pipeline-draft/layout/lanes/analysis-pipeline-draft-layout-lanes.service";
import { AnalysisPipelineDraftLayoutRelationsService } from "../../../services/analysis-pipeline-draft/layout/relations/analysis-pipeline-draft-layout-relations.service";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import * as Layout from "../../../services/analysis-pipeline-draft/layout/constants/analysis-pipeline-draft-layout.constants";

describe("AnalysisPipelineDraftLayoutPlannerService", () => {
  it("spreads large Tracker scopes horizontally instead of growing as one vertical list", () => {
    const planner = new AnalysisPipelineDraftLayoutPlannerService(
      new AnalysisPipelineDraftLayoutRelationsService(),
      new AnalysisPipelineDraftLayoutLanesService(),
    );
    const nodes: AnalysisPipelineDraftNode[] = [
      makeNode("start", "start"),
      makeNode("task-ROOT-1", "tracker"),
      makeNode("context", "context"),
      makeNode("agent", "agent"),
      makeNode("ready", "ready"),
    ];
    const edges: AnalysisPipelineDraftEdge[] = [
      { id: "start->task-ROOT-1", from: "start", to: "task-ROOT-1", label: "root" },
    ];

    for (let index = 1; index <= 12; index += 1) {
      const taskId = `task-CHILD-${index}`;
      const sourceId = `comments-CHILD-${index}`;
      nodes.push(makeNode(taskId, "tracker"), makeNode(sourceId, "comment"));
      edges.push(
        { id: `task-ROOT-1->${taskId}`, from: "task-ROOT-1", to: taskId, label: "child" },
        { id: `${taskId}->${sourceId}`, from: taskId, to: sourceId, label: null },
      );
    }

    const planned = planner.plan(nodes, edges);
    const trackerNodes = planned.filter((node) => node.kind === "tracker");
    const roundedY = new Set(trackerNodes.map((node) => Math.round(node.y)));
    const trackerXs = trackerNodes.map((node) => node.x);

    expect(roundedY.size).toBeLessThanOrEqual(4);
    expect(Math.max(...trackerXs) - Math.min(...trackerXs)).toBeGreaterThanOrEqual(1_500);
  });

  it("places chunk planning nodes between model calls and final artifacts", () => {
    const planner = new AnalysisPipelineDraftLayoutPlannerService(
      new AnalysisPipelineDraftLayoutRelationsService(),
      new AnalysisPipelineDraftLayoutLanesService(),
    );
    const nodes: AnalysisPipelineDraftNode[] = [
      makeNode("start", "start"),
      makeNode("task-ROOT-1", "tracker"),
      makeNode("context", "context"),
      makeNode("agent", "agent"),
      makeNode("model-llm-generation", "agent"),
      makeNode("chunk-review-plan", "artifact"),
      makeNode("chunk-review-1", "artifact"),
      makeNode("review", "artifact"),
      makeNode("ready", "ready"),
    ];
    const edges: AnalysisPipelineDraftEdge[] = [
      { id: "start->task-ROOT-1", from: "start", to: "task-ROOT-1", label: "root" },
      { id: "task-ROOT-1->context", from: "task-ROOT-1", to: "context", label: "evidence" },
      { id: "context->agent", from: "context", to: "agent", label: null },
      { id: "agent->model-llm-generation", from: "agent", to: "model-llm-generation", label: "model" },
      { id: "model-llm-generation->chunk-review-plan", from: "model-llm-generation", to: "chunk-review-plan", label: "chunking" },
      { id: "chunk-review-plan->chunk-review-1", from: "chunk-review-plan", to: "chunk-review-1", label: null },
      { id: "chunk-review-1->review", from: "chunk-review-1", to: "review", label: null },
      { id: "review->ready", from: "review", to: "ready", label: null },
    ];

    const planned = planner.plan(nodes, edges);
    const model = planned.find((node) => node.id === "model-llm-generation");
    const chunk = planned.find((node) => node.id === "chunk-review-plan");
    const review = planned.find((node) => node.id === "review");

    expect(model?.x).toBeLessThan(chunk?.x ?? 0);
    expect(chunk?.x).toBeLessThan(review?.x ?? 0);
  });

  it("keeps dense workflow cards from overlapping", () => {
    const planner = new AnalysisPipelineDraftLayoutPlannerService(
      new AnalysisPipelineDraftLayoutRelationsService(),
      new AnalysisPipelineDraftLayoutLanesService(),
    );
    const nodes: AnalysisPipelineDraftNode[] = [
      makeNode("start", "start"),
      makeNode("task-ROOT-1", "tracker"),
      makeNode("context", "context"),
      makeNode("browser", "browser"),
      makeNode("agent", "agent"),
      makeNode("tool-tracker", "agent"),
      makeNode("tool-vlm", "agent"),
      makeNode("model-review", "agent"),
      makeNode("knowledge-tms", "agent"),
      makeNode("chunk-review-plan", "artifact"),
      makeNode("chunk-review-1", "artifact"),
      makeNode("review", "artifact"),
      makeNode("test-cases", "artifact"),
      makeNode("tms-publication", "publication"),
      makeNode("wiki-publication", "publication"),
      makeNode("ready", "ready"),
    ];
    const edges: AnalysisPipelineDraftEdge[] = [
      { id: "start->task-ROOT-1", from: "start", to: "task-ROOT-1", label: "root" },
      { id: "task-ROOT-1->context", from: "task-ROOT-1", to: "context", label: "evidence" },
      { id: "context->browser", from: "context", to: "browser", label: null },
      { id: "browser->agent", from: "browser", to: "agent", label: null },
      { id: "agent->tool-tracker", from: "agent", to: "tool-tracker", label: "tool" },
      { id: "tool-tracker->model-review", from: "tool-tracker", to: "model-review", label: "model" },
      { id: "model-review->chunk-review-plan", from: "model-review", to: "chunk-review-plan", label: "chunks" },
      { id: "chunk-review-plan->review", from: "chunk-review-plan", to: "review", label: null },
      { id: "review->tms-publication", from: "review", to: "tms-publication", label: null },
      { id: "tms-publication->ready", from: "tms-publication", to: "ready", label: null },
    ];

    for (let index = 1; index <= 9; index += 1) {
      const taskId = `task-CHILD-${index}`;
      nodes.push(
        makeNode(taskId, "tracker"),
        makeNode(`comments-CHILD-${index}`, "comment"),
        makeNode(`attachments-CHILD-${index}`, "attachment"),
        makeNode(`images-CHILD-${index}`, "image"),
        makeNode(`history-CHILD-${index}`, "history"),
      );
      edges.push(
        { id: `task-ROOT-1->${taskId}`, from: "task-ROOT-1", to: taskId, label: "child" },
        { id: `${taskId}->comments-CHILD-${index}`, from: taskId, to: `comments-CHILD-${index}`, label: null },
        { id: `${taskId}->attachments-CHILD-${index}`, from: taskId, to: `attachments-CHILD-${index}`, label: null },
        { id: `${taskId}->images-CHILD-${index}`, from: taskId, to: `images-CHILD-${index}`, label: null },
        { id: `${taskId}->history-CHILD-${index}`, from: taskId, to: `history-CHILD-${index}`, label: null },
      );
    }

    const planned = planner.plan(nodes, edges);

    expect(overlappingPairs(planned)).toEqual([]);
  });

  it("fans task source cards instead of stacking them into a rigid column", () => {
    const planner = new AnalysisPipelineDraftLayoutPlannerService(
      new AnalysisPipelineDraftLayoutRelationsService(),
      new AnalysisPipelineDraftLayoutLanesService(),
    );
    const nodes: AnalysisPipelineDraftNode[] = [
      makeNode("start", "start"),
      makeNode("task-ROOT-1", "tracker"),
      makeNode("comments-ROOT-1", "comment"),
      makeNode("attachments-ROOT-1", "attachment"),
      makeNode("images-ROOT-1", "image"),
      makeNode("history-ROOT-1", "history"),
      makeNode("context", "context"),
      makeNode("agent", "agent"),
      makeNode("ready", "ready"),
    ];
    const edges: AnalysisPipelineDraftEdge[] = [
      { id: "start->task-ROOT-1", from: "start", to: "task-ROOT-1", label: "root" },
      { id: "task-ROOT-1->comments-ROOT-1", from: "task-ROOT-1", to: "comments-ROOT-1", label: null },
      { id: "task-ROOT-1->attachments-ROOT-1", from: "task-ROOT-1", to: "attachments-ROOT-1", label: null },
      { id: "task-ROOT-1->images-ROOT-1", from: "task-ROOT-1", to: "images-ROOT-1", label: null },
      { id: "task-ROOT-1->history-ROOT-1", from: "task-ROOT-1", to: "history-ROOT-1", label: null },
      { id: "task-ROOT-1->context", from: "task-ROOT-1", to: "context", label: "evidence" },
      { id: "context->agent", from: "context", to: "agent", label: null },
      { id: "agent->ready", from: "agent", to: "ready", label: null },
    ];

    const planned = planner.plan(nodes, edges);
    const sourceXs = planned
      .filter((node) => ["comment", "attachment", "image", "history"].includes(node.kind))
      .map((node) => node.x);

    expect(new Set(sourceXs).size).toBeGreaterThan(2);
    expect(overlappingPairs(planned)).toEqual([]);
  });

  it("switches huge workflows to a readable rail layout without decorative fan-out", () => {
    const planner = new AnalysisPipelineDraftLayoutPlannerService(
      new AnalysisPipelineDraftLayoutRelationsService(),
      new AnalysisPipelineDraftLayoutLanesService(),
    );
    const nodes: AnalysisPipelineDraftNode[] = [
      makeNode("start", "start"),
      makeNode("task-ROOT-1", "tracker"),
      makeNode("context", "context"),
      makeNode("browser", "browser"),
      makeNode("agent", "agent"),
      makeNode("ready", "ready"),
    ];
    const edges: AnalysisPipelineDraftEdge[] = [
      { id: "start->task-ROOT-1", from: "start", to: "task-ROOT-1", label: "root" },
      { id: "task-ROOT-1->context", from: "task-ROOT-1", to: "context", label: "evidence" },
      { id: "context->browser", from: "context", to: "browser", label: null },
      { id: "browser->agent", from: "browser", to: "agent", label: null },
      { id: "agent->ready", from: "agent", to: "ready", label: null },
    ];

    for (let index = 1; index <= 26; index += 1) {
      const taskId = `task-CHILD-${index}`;
      nodes.push(
        makeNode(taskId, "tracker"),
        makeNode(`comments-CHILD-${index}`, "comment"),
        makeNode(`attachments-CHILD-${index}`, "attachment"),
        makeNode(`images-CHILD-${index}`, "image"),
        makeNode(`history-CHILD-${index}`, "history"),
      );
      edges.push(
        { id: `task-ROOT-1->${taskId}`, from: "task-ROOT-1", to: taskId, label: "child" },
        { id: `${taskId}->comments-CHILD-${index}`, from: taskId, to: `comments-CHILD-${index}`, label: null },
        { id: `${taskId}->attachments-CHILD-${index}`, from: taskId, to: `attachments-CHILD-${index}`, label: null },
        { id: `${taskId}->images-CHILD-${index}`, from: taskId, to: `images-CHILD-${index}`, label: null },
        { id: `${taskId}->history-CHILD-${index}`, from: taskId, to: `history-CHILD-${index}`, label: null },
      );
    }

    const planned = planner.plan(nodes, edges);
    const firstDenseColumnTaskXs = Array.from({ length: 6 }, (_, index) =>
      planned.find((node) => node.id === `task-CHILD-${index + 1}`)?.x,
    );
    const firstTaskSourceXs = [
      "comments-CHILD-1",
      "attachments-CHILD-1",
      "images-CHILD-1",
      "history-CHILD-1",
    ].map((id) => planned.find((node) => node.id === id)?.x);

    expect(new Set(firstDenseColumnTaskXs).size).toBe(1);
    expect(new Set(firstTaskSourceXs).size).toBe(1);
    expect(overlappingPairs(planned)).toEqual([]);
  });
});

function makeNode(
  id: string,
  kind: AnalysisPipelineDraftNode["kind"],
): AnalysisPipelineDraftNode {
  return {
    id,
    kind,
    tone: "neutral",
    label: id,
    subtitle: "",
    x: 0,
    y: 0,
  };
}

function overlappingPairs(
  nodes: readonly AnalysisPipelineDraftNode[],
): readonly string[] {
  const pairs: string[] = [];
  const margin = 12;

  for (let leftIndex = 0; leftIndex < nodes.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < nodes.length;
      rightIndex += 1
    ) {
      const left = nodes[leftIndex];
      const right = nodes[rightIndex];
      if (!left || !right) continue;
      if (rectanglesOverlap(left, right, margin)) {
        pairs.push(`${left.id}<->${right.id}`);
      }
    }
  }

  return pairs;
}

function rectanglesOverlap(
  left: AnalysisPipelineDraftNode,
  right: AnalysisPipelineDraftNode,
  margin: number,
): boolean {
  return (
    left.x - margin < right.x + Layout.PIPELINE_DRAFT_NODE_WIDTH + margin &&
    left.x + Layout.PIPELINE_DRAFT_NODE_WIDTH + margin > right.x - margin &&
    left.y - margin < right.y + Layout.PIPELINE_DRAFT_NODE_HEIGHT + margin &&
    left.y + Layout.PIPELINE_DRAFT_NODE_HEIGHT + margin > right.y - margin
  );
}
