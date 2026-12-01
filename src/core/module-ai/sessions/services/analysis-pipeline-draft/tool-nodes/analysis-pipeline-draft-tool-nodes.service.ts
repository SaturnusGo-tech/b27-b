import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import { AnalysisMode } from "../../../types/analysis-mode/analysis-mode";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
  AnalysisPipelineDraftNodeTone,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import type { PreviewAnalysisPipelineDto } from "../../../dto/preview-analysis-pipeline/preview-analysis-pipeline.dto";
import {
  AnalysisPipelineDraftToolStatsService,
  type DocumentationBindingPreview,
  type ReaderFamily,
} from "./stats/analysis-pipeline-draft-tool-stats.service";

type AgentMcpServerKey =
  | "tracker"
  | "wiki"
  | "tms"
  | "figma"
  | "miro"
  | "devtools"
  | "vlm";

type ToolNodeBuildInput = Readonly<{
  tasks: readonly TrackerIssueSnapshot[];
  documentationBindings: readonly DocumentationBindingPreview[];
  mode: AnalysisMode;
  dto: PreviewAnalysisPipelineDto;
}>;

type ToolNodeSpec = Readonly<{
  id: string;
  kind: AnalysisPipelineDraftNode["kind"];
  tone: AnalysisPipelineDraftNodeTone;
  label: string;
  subtitle: string;
}>;

@Injectable()
export class AnalysisPipelineDraftToolNodesService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly stats: AnalysisPipelineDraftToolStatsService,
  ) {}

  public addContextToolNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: ToolNodeBuildInput,
  ): string[] {
    return this.contextToolSpecs(input).map((spec) => {
      const id = `tool-${spec.id}`;
      nodes.push({ ...spec, id, x: 0, y: 0 });
      edges.push({ id: `context->${id}`, from: "context", to: id, label: "tool" });
      return id;
    });
  }

  public addModelNode(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: ToolNodeBuildInput,
    parentId: string,
  ): string {
    const id = "model-llm-generation";
    nodes.push({
      id,
      kind: "agent",
      tone: "amber",
      label: "Вызов LLM-модели",
      subtitle: this.modelSubtitle(input.dto),
      x: 0,
      y: 0,
    });
    edges.push({ id: `${parentId}->${id}`, from: parentId, to: id, label: "model" });
    return id;
  }

  public addTmsKnowledgeNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: ToolNodeBuildInput,
    parentId: string,
  ): string {
    if (
      input.mode === AnalysisMode.RequirementsReview ||
      !this.config.tms.knowledge.enabled ||
      this.config.tms.knowledge.sources.length === 0
    ) {
      return parentId;
    }

    const rootId = "knowledge-tms";
    const profileId = "knowledge-tms-profile";
    nodes.push({
      id: rootId,
      kind: "agent",
      tone: "violet",
      label: "Подбор QA-эталонов из TMS",
      subtitle: "Read-only поиск похожих кейсов перед генерацией новых тест-кейсов",
      x: 0,
      y: 0,
    });
    edges.push({
      id: `${parentId}->${rootId}`,
      from: parentId,
      to: rootId,
      label: "read-only",
    });

    const sourceNodeIds = this.config.tms.knowledge.sources.map((source) => {
      const sourceId = `knowledge-tms-source-${this.safeNodeId(source.label)}`;
      nodes.push({
        id: sourceId,
        kind: "agent",
        tone: "blue",
        label: `TMS: ${source.label}`,
        subtitle: `${source.projectId} · ${source.workspace ?? "workspace по умолчанию"}`,
        x: 0,
        y: 0,
      });
      edges.push({
        id: `${rootId}->${sourceId}`,
        from: rootId,
        to: sourceId,
        label: "lookup",
      });
      return sourceId;
    });

    nodes.push({
      id: profileId,
      kind: "agent",
      tone: "green",
      label: "QA-профиль тест-кейсов",
      subtitle: `До ${this.config.tms.knowledge.maxMatches} эталонов · стиль, предусловия, шаги и expected result`,
      x: 0,
      y: 0,
    });
    (sourceNodeIds.length > 0 ? sourceNodeIds : [rootId]).forEach((sourceId) =>
      edges.push({
        id: `${sourceId}->${profileId}`,
        from: sourceId,
        to: profileId,
        label: "profile",
      }),
    );

    return profileId;
  }

  public addStagedExecutionNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: ToolNodeBuildInput,
    parentId: string,
  ): string {
    const plan = this.stagedExecutionPlan(input);
    if (!plan.enabled) {
      return parentId;
    }

    const stagedId = "staged-execution-policy";
    const checkpointId = "staged-checkpoints";
    const cooldownId = "staged-artifact-cooldown";
    nodes.push({
      id: stagedId,
      kind: "agent",
      tone: plan.mode === "large_epic" ? "violet" : "amber",
      label: plan.mode === "large_epic" ? "Large Epic staged run" : "Staged chunked run",
      subtitle: plan.summary,
      x: 0,
      y: 0,
    });
    edges.push({
      id: `${parentId}->${stagedId}`,
      from: parentId,
      to: stagedId,
      label: "staged",
    });

    nodes.push({
      id: checkpointId,
      kind: "artifact",
      tone: "green",
      label: "Checkpoints и resume",
      subtitle:
        "Каждая AI-волна сохраняет результат; повторный запуск продолжает с последнего готового шага",
      x: 0,
      y: 0,
    });
    edges.push({
      id: `${stagedId}->${checkpointId}`,
      from: stagedId,
      to: checkpointId,
      label: "checkpoint",
    });

    nodes.push({
      id: cooldownId,
      kind: "agent",
      tone: "blue",
      label: "Provider cooldown / freeze",
      subtitle: "При 429/timeout SOVA замораживает волну и продолжает после retry delay",
      x: 0,
      y: 0,
    });
    edges.push({
      id: `${checkpointId}->${cooldownId}`,
      from: checkpointId,
      to: cooldownId,
      label: "resume",
    });

    return cooldownId;
  }

  private contextToolSpecs(input: ToolNodeBuildInput): ToolNodeSpec[] {
    const stats = this.stats.collect(input);
    const specs: ToolNodeSpec[] = [];

    if (input.tasks.length > 0) {
      specs.push(this.serverSpec("tracker", "MCP: Tracker", "Чтение задач, связей, комментариев, вложений и истории", "agent", "blue"));
    }
    specs.push(...this.readerSpecs(stats.readerFamilies));
    if (stats.imageCount > 0) specs.push(this.vlmSpec(stats.imageCount));
    if (this.config.visualTrace.enabled) specs.push(this.visualTraceSpec());
    if (stats.figmaLinks > 0) {
      specs.push(this.serverSpec("figma", "MCP: Figma", `Figma-ссылок: ${stats.figmaLinks}`, "browser", "violet"));
    }
    if (stats.miroLinks > 0) {
      specs.push(this.serverSpec("miro", "MCP: Miro", `Miro-ссылок: ${stats.miroLinks}`, "browser", "violet"));
    }
    if (this.config.agentMcpTools.devtools.enabled && this.config.visualTrace.enabled) {
      specs.push(this.serverSpec("devtools", "MCP: DevTools", "DOM, network, console и runtime-сигналы live UI", "browser", "amber"));
    }
    if (input.dto.wikiDocumentation?.writeConsent === true || stats.wikiLinks > 0) {
      specs.push(this.serverSpec("wiki", "MCP: Wiki", "Чтение/создание бизнес-документации по policy", "agent", "violet"));
    }
    if (input.dto.publishTestCasesToTms === true && input.mode !== AnalysisMode.RequirementsReview) {
      specs.push(this.serverSpec("tms", "MCP: TMS", "Поиск, обновление и публикация тест-кейсов в sandbox SOVA", "agent", "violet"));
    }

    return specs;
  }

  private readerSpecs(families: ReadonlySet<ReaderFamily>): ToolNodeSpec[] {
    const labels: Record<ReaderFamily, Readonly<{ label: string; subtitle: string }>> = {
      pdf: { label: "PDF reader", subtitle: "Извлечение текста, страниц и visual evidence из PDF" },
      spreadsheet: { label: "XLSX/CSV reader", subtitle: "Чтение таблиц, листов и структурированных данных" },
      word: { label: "DOCX reader", subtitle: "Разбор Word-документов и текстовых спецификаций" },
      text: { label: "Markdown/Text reader", subtitle: "Чтение Markdown, plain text и лёгких спецификаций" },
      html: { label: "HTML/Wiki reader", subtitle: "Чтение Wiki/HTML-страниц и связанной документации" },
    };

    return [...families].map((family) => ({
      id: `reader-${family}`,
      kind: "attachment",
      tone: "green",
      label: labels[family].label,
      subtitle: labels[family].subtitle,
    }));
  }

  private vlmSpec(imageCount: number): ToolNodeSpec {
    const server = this.config.agentMcpTools.vlm;
    const channel =
      this.config.agentMcpTools.enabled && server.enabled
        ? `${server.serverName} · ${server.transport}`
        : "internal VLM boundary";

    return {
      id: "vlm-model",
      kind: "image",
      tone: "violet",
      label: "VLM-анализ картинок",
      subtitle: this.config.vlm.enabled
        ? `Картинок к осмотру: ${imageCount} · ${channel} · OCR/crops по policy`
        : `Картинок к осмотру: ${imageCount} · VLM выключена в env`,
    };
  }

  private visualTraceSpec(): ToolNodeSpec {
    return {
      id: "visual-trace",
      kind: "browser",
      tone: "violet",
      label: "Playwright visual trace",
      subtitle: "Открытие Tracker/Wiki/TMS/документов в браузерном мультике",
    };
  }

  private serverSpec(
    key: AgentMcpServerKey,
    label: string,
    purpose: string,
    kind: AnalysisPipelineDraftNode["kind"],
    tone: AnalysisPipelineDraftNodeTone,
  ): ToolNodeSpec {
    const server = this.config.agentMcpTools[key];
    const enabled = this.config.agentMcpTools.enabled && server.enabled;

    return {
      id: `mcp-${key}`,
      kind,
      tone,
      label,
      subtitle: enabled
        ? `${server.serverName} · ${server.transport} · ${purpose}`
        : `${purpose} · MCP выключен в env`,
    };
  }

  private modelSubtitle(dto: PreviewAnalysisPipelineDto): string {
    const mode = dto.modelSelection?.mode ?? "auto";
    const model = dto.modelSelection?.modelId ?? "policy-selected model";
    return `${mode} · ${model} · итоговые артефакты строятся после evidence`;
  }

  private stagedExecutionPlan(input: ToolNodeBuildInput): Readonly<{
    enabled: boolean;
    mode: "chunked_medium" | "large_epic" | "standard";
    summary: string;
  }> {
    const sourceCount = input.tasks.length + input.documentationBindings.length;
    const largeThreshold = this.config.ai.largeEpic.sourceThreshold;
    const reviewThreshold = this.config.requirementsReview.chunkMinSourceCount;
    const testCasesThreshold = this.config.testCases.chunkMinSourceCount;
    const reviewRequired = input.mode !== AnalysisMode.TestCasesOnly;
    const testCasesRequired = input.mode !== AnalysisMode.RequirementsReview;
    const streamThresholds = [
      reviewRequired ? reviewThreshold : null,
      testCasesRequired ? testCasesThreshold : null,
    ].filter((value): value is number => value !== null);
    const streamThreshold =
      streamThresholds.length > 0 ? Math.min(...streamThresholds) : largeThreshold;

    if (!this.config.ai.largeEpic.enabled || sourceCount < streamThreshold) {
      return {
        enabled: false,
        mode: "standard",
        summary: "scope пойдёт стандартным проходом",
      };
    }

    const mode = sourceCount >= largeThreshold ? "large_epic" : "chunked_medium";
    const chunks = Math.max(
      1,
      Math.ceil(
        sourceCount /
          Math.max(
            1,
            Math.min(
              reviewRequired
                ? this.config.requirementsReview.chunkMaxSources
                : Number.MAX_SAFE_INTEGER,
              testCasesRequired
                ? this.config.testCases.chunkMaxSources
                : Number.MAX_SAFE_INTEGER,
            ),
          ),
      ),
    );

    return {
      enabled: true,
      mode,
      summary:
        `${sourceCount} источников · примерно ${chunks} AI-волн · ` +
        `checkpoint/resume · concurrency ${mode === "large_epic" ? this.config.ai.largeEpic.globalConcurrency : Math.min(2, this.config.ai.orchestration.maxParallelChunks)}`,
    };
  }

  private safeNodeId(value: string): string {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9а-яё_-]+/giu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "source";
  }
}
