import { Injectable } from "@nestjs/common";

import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import { AnalysisMode } from "../../../types/analysis-mode/analysis-mode";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import type { PreviewAnalysisPipelineDto } from "../../../dto/preview-analysis-pipeline/preview-analysis-pipeline.dto";
import { AnalysisPipelineDraftOutputNodesService } from "../output-nodes/analysis-pipeline-draft-output-nodes.service";
import { AnalysisPipelineDraftTaskNodesService } from "../task-nodes/analysis-pipeline-draft-task-nodes.service";
import { AnalysisPipelineDraftLayoutPlannerService } from "../layout/analysis-pipeline-draft-layout-planner.service";
import { AnalysisPipelineDraftToolNodesService } from "../tool-nodes/analysis-pipeline-draft-tool-nodes.service";

type PipelineDraftGraphBuildInput = Readonly<{
  tasks: readonly TrackerIssueSnapshot[];
  rootKeys: ReadonlySet<string>;
  documentationBindings: readonly { documentationUrl: string }[];
  mode: AnalysisMode;
  language: "ru" | "en";
  dto: PreviewAnalysisPipelineDto;
}>;

type PipelineDraftGraph = Readonly<{
  nodes: AnalysisPipelineDraftNode[];
  edges: AnalysisPipelineDraftEdge[];
}>;

@Injectable()
export class AnalysisPipelineDraftGraphBuilderService {
  constructor(
    private readonly taskNodes: AnalysisPipelineDraftTaskNodesService,
    private readonly outputNodes: AnalysisPipelineDraftOutputNodesService,
    private readonly toolNodes: AnalysisPipelineDraftToolNodesService,
    private readonly layoutPlanner: AnalysisPipelineDraftLayoutPlannerService,
  ) {}

  build(input: PipelineDraftGraphBuildInput): PipelineDraftGraph {
    const nodes: AnalysisPipelineDraftNode[] = [];
    const edges: AnalysisPipelineDraftEdge[] = [];

    this.pushNode(nodes, {
      id: "start",
      label: "Новый запуск",
      subtitle: "SOVA готовит рабочий процесс",
      x: 120,
      y: 250,
      kind: "start",
      tone: "neutral",
    });
    const trackerNodes = this.taskNodes.addTaskNodes(
      nodes,
      edges,
      input.tasks,
      input.rootKeys,
    );

    this.addProcessingNodes(nodes, edges, trackerNodes, input);
    return { nodes: this.layoutPlanner.plan(nodes, edges), edges };
  }

  private addProcessingNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    trackerNodes: Readonly<{
      taskNodeIds: readonly string[];
      sourceNodeIds: readonly string[];
    }>,
    input: PipelineDraftGraphBuildInput,
  ): void {
    this.pushNode(nodes, {
      id: "context",
      label: "Сбор контекста",
      subtitle: this.contextSubtitle(
        input.tasks.length,
        input.documentationBindings.length,
      ),
      x: 1440,
      y: 250,
      kind: "context",
      tone: "green",
    });
    const contextParents = this.contextParents(trackerNodes.taskNodeIds, edges);
    contextParents.forEach((target) =>
      this.pushEdge(edges, target, "context", "evidence"),
    );
    const toolNodeIds = this.toolNodes.addContextToolNodes(nodes, edges, {
      tasks: input.tasks,
      documentationBindings: input.documentationBindings,
      mode: input.mode,
      dto: input.dto,
    });

    this.pushNode(nodes, {
      id: "browser",
      label: "Живой обход",
      subtitle: "Tracker, Wiki, TMS и документы показываются в visual trace",
      x: 1760,
      y: 250,
      kind: "browser",
      tone: "violet",
    });
    if (toolNodeIds.length > 0) {
      toolNodeIds.forEach((toolNodeId) =>
        this.pushEdge(edges, toolNodeId, "browser", "ready"),
      );
    } else {
      this.pushEdge(edges, "context", "browser");
    }

    this.pushNode(nodes, {
      id: "agent",
      label: "Агентское решение",
      subtitle: this.modeSubtitle(input.mode, input.language),
      x: 2080,
      y: 250,
      kind: "agent",
      tone: "amber",
    });
    this.pushEdge(edges, "browser", "agent");
    const modelNodeId = this.toolNodes.addModelNode(nodes, edges, {
      tasks: input.tasks,
      documentationBindings: input.documentationBindings,
      mode: input.mode,
      dto: input.dto,
    }, "agent");
    const stagedNodeId = this.toolNodes.addStagedExecutionNodes(
      nodes,
      edges,
      {
        tasks: input.tasks,
        documentationBindings: input.documentationBindings,
        mode: input.mode,
        dto: input.dto,
      },
      modelNodeId,
    );
    const testCasesParentId = this.toolNodes.addTmsKnowledgeNodes(
      nodes,
      edges,
      {
        tasks: input.tasks,
        documentationBindings: input.documentationBindings,
        mode: input.mode,
        dto: input.dto,
      },
      stagedNodeId,
    );

    const artifactNodeIds = this.outputNodes.addArtifactNodes(nodes, edges, {
      mode: input.mode,
      parentId: stagedNodeId,
      testCasesParentId,
      tasks: input.tasks,
      documentationBindings: input.documentationBindings,
    });
    const publicationNodeIds = this.outputNodes.addPublicationNodes(
      nodes,
      edges,
      artifactNodeIds,
      input.dto,
      input.mode,
    );
    const readyParents =
      publicationNodeIds.length > 0 ? publicationNodeIds : artifactNodeIds;

    this.pushNode(nodes, {
      id: "ready",
      label: "Готово к запуску",
      subtitle: "После запуска SOVA выполнит этот процесс по policy",
      x: 3020,
      y: 250,
      kind: "ready",
      tone: "green",
    });
    readyParents.forEach((parent) => this.pushEdge(edges, parent, "ready"));
  }

  private pushNode(
    nodes: AnalysisPipelineDraftNode[],
    node: AnalysisPipelineDraftNode,
  ): void {
    nodes.push(node);
  }

  private pushEdge(
    edges: AnalysisPipelineDraftEdge[],
    from: string,
    to: string,
    label: string | null = null,
  ): void {
    edges.push({ id: `${from}->${to}`, from, to, label });
  }

  private contextParents(
    taskNodeIds: readonly string[],
    edges: readonly AnalysisPipelineDraftEdge[],
  ): readonly string[] {
    const rootParents = taskNodeIds.filter((taskNodeId) =>
      edges.some((edge) => edge.from === "start" && edge.to === taskNodeId),
    );

    return rootParents.length > 0 ? rootParents : taskNodeIds;
  }

  private contextSubtitle(
    trackerCount: number,
    documentationCount: number,
  ): string {
    const trackerPart =
      trackerCount > 0
        ? `Tracker-задач: ${trackerCount}`
        : "Tracker scope ещё не выбран";
    const docsPart =
      documentationCount > 0
        ? `документов: ${documentationCount}`
        : "документы подключаются опционально";

    return `${trackerPart} · ${docsPart}`;
  }

  private modeSubtitle(mode: AnalysisMode, language: "ru" | "en"): string {
    const languageLabel = language === "ru" ? "RU" : "EN";

    if (mode === AnalysisMode.RequirementsReview) {
      return `Ревью требований · ${languageLabel}`;
    }
    if (mode === AnalysisMode.TestCasesOnly) {
      return `Только тест-кейсы · ${languageLabel}`;
    }
    return `Ревью требований и тест-кейсы · ${languageLabel}`;
  }

}
