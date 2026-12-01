import { AnalysisPipelineDraftSourceNodesService } from "../../../services/analysis-pipeline-draft/source-nodes/analysis-pipeline-draft-source-nodes.service";
import { AnalysisPipelineDraftTaskNodesService } from "../../../services/analysis-pipeline-draft/task-nodes/analysis-pipeline-draft-task-nodes.service";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import type {
  TrackerIssueLink,
  TrackerIssueSnapshot,
} from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";

describe("AnalysisPipelineDraftTaskNodesService", () => {
  it("connects promoted linked Tracker tasks to the task that discovered them", () => {
    const service = new AnalysisPipelineDraftTaskNodesService(
      new AnalysisPipelineDraftSourceNodesService(),
    );
    const nodes: AnalysisPipelineDraftNode[] = [];
    const edges: AnalysisPipelineDraftEdge[] = [];

    service.addTaskNodes(
      nodes,
      edges,
      [
        issue("ROOT-1", [{ key: "RELATED-1", relation: "related" }]),
        issue("RELATED-1"),
      ],
      new Set(["ROOT-1"]),
    );

    expect(edges).toContainEqual({
      id: "task-ROOT-1->task-RELATED-1",
      from: "task-ROOT-1",
      to: "task-RELATED-1",
      label: "related",
    });
    expect(edges).not.toContainEqual({
      id: "start->task-RELATED-1",
      from: "start",
      to: "task-RELATED-1",
      label: "linked",
    });
  });
});

function issue(
  key: string,
  links: readonly TrackerIssueLink[] = [],
): TrackerIssueSnapshot {
  return {
    sourceId: `tracker:${key}`,
    key,
    title: key,
    browserUrl: null,
    description: "",
    status: "Open",
    priority: null,
    issueType: "Task",
    tags: [],
    parentKey: null,
    epicKey: null,
    links,
    comments: [],
    attachments: [],
    historySignals: [],
    createdAt: null,
    updatedAt: null,
  };
}
