import { AnalysisPipelineDraftToolNodesService } from "../../../services/analysis-pipeline-draft/tool-nodes/analysis-pipeline-draft-tool-nodes.service";
import { AnalysisMode } from "../../../types/analysis-mode/analysis-mode";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";

describe("AnalysisPipelineDraftToolNodesService TMS knowledge", () => {
  it("adds a read-only TMS knowledge branch before test-case artifacts", () => {
    const service = new AnalysisPipelineDraftToolNodesService(
      {
        tms: {
          knowledge: {
            enabled: true,
            maxMatches: 18,
            sources: [
              {
                label: "mobile",
                projectId: "curly-example-explore",
                workspace: "example_exploring",
                webUrl: "https://qa.example.org/tms/projects/curly-example-explore/testcases",
                testCasesPath: "tms/projects/curly-example-explore/testcases",
              },
              {
                label: "crm",
                projectId: "curly-example-explore-crm",
                workspace: "example_exploring",
                webUrl: "https://qa.example.org/tms/projects/curly-example-explore-crm/testcases",
                testCasesPath: "tms/projects/curly-example-explore-crm/testcases",
              },
            ],
          },
        },
      } as any,
      {} as any,
    );
    const nodes: AnalysisPipelineDraftNode[] = [];
    const edges: AnalysisPipelineDraftEdge[] = [];

    const parentId = service.addTmsKnowledgeNodes(
      nodes,
      edges,
      {
        tasks: [],
        documentationBindings: [],
        mode: AnalysisMode.RequirementsReviewAndTestCases,
        dto: {},
      },
      "model-llm-generation",
    );

    expect(parentId).toBe("knowledge-tms-profile");
    expect(nodes.map((node) => node.id)).toEqual([
      "knowledge-tms",
      "knowledge-tms-source-mobile",
      "knowledge-tms-source-crm",
      "knowledge-tms-profile",
    ]);
    expect(edges).toContainEqual({
      id: "model-llm-generation->knowledge-tms",
      from: "model-llm-generation",
      to: "knowledge-tms",
      label: "read-only",
    });
    expect(edges).toContainEqual({
      id: "knowledge-tms-source-mobile->knowledge-tms-profile",
      from: "knowledge-tms-source-mobile",
      to: "knowledge-tms-profile",
      label: "profile",
    });
  });

  it("adds staged execution visibility for medium and large chunked scopes", () => {
    const service = new AnalysisPipelineDraftToolNodesService(
      {
        ai: {
          largeEpic: {
            enabled: true,
            sourceThreshold: 80,
            globalConcurrency: 2,
          },
          orchestration: {
            maxParallelChunks: 4,
          },
        },
        requirementsReview: {
          chunkMinSourceCount: 45,
          chunkMaxSources: 30,
        },
        testCases: {
          chunkMinSourceCount: 35,
          chunkMaxSources: 12,
        },
      } as any,
      {} as any,
    );
    const nodes: AnalysisPipelineDraftNode[] = [];
    const edges: AnalysisPipelineDraftEdge[] = [];

    const parentId = service.addStagedExecutionNodes(
      nodes,
      edges,
      {
        tasks: Array.from({ length: 52 }, (_, index) => ({ key: `TASK-${index}` })) as any,
        documentationBindings: [],
        mode: AnalysisMode.RequirementsReviewAndTestCases,
        dto: {},
      },
      "model-llm-generation",
    );

    expect(parentId).toBe("staged-artifact-cooldown");
    expect(nodes.map((node) => node.id)).toEqual([
      "staged-execution-policy",
      "staged-checkpoints",
      "staged-artifact-cooldown",
    ]);
    expect(nodes[0]).toMatchObject({
      label: "Staged chunked run",
      tone: "amber",
    });
    expect(edges).toContainEqual({
      id: "model-llm-generation->staged-execution-policy",
      from: "model-llm-generation",
      to: "staged-execution-policy",
      label: "staged",
    });
  });
});
