import { Injectable } from "@nestjs/common";

import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import { AnalysisMode } from "../../../types/analysis-mode/analysis-mode";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
  AnalysisPipelineDraftNodeTone,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import type { PreviewAnalysisPipelineDto } from "../../../dto/preview-analysis-pipeline/preview-analysis-pipeline.dto";
import { AnalysisPipelineDraftChunkNodesService } from "./chunks/analysis-pipeline-draft-chunk-nodes.service";

type ArtifactNodeBuildInput = Readonly<{
  mode: AnalysisMode;
  parentId: string;
  testCasesParentId?: string;
  tasks: readonly TrackerIssueSnapshot[];
  documentationBindings: readonly { documentationUrl: string }[];
}>;

@Injectable()
export class AnalysisPipelineDraftOutputNodesService {
  public constructor(
    private readonly chunkNodes: AnalysisPipelineDraftChunkNodesService,
  ) {}

  addArtifactNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: ArtifactNodeBuildInput,
  ): string[] {
    const artifactNodeIds: string[] = [];
    const chunkParents = this.chunkNodes.addChunkNodes(nodes, edges, input);

    if (input.mode !== AnalysisMode.TestCasesOnly) {
      const y = input.mode === AnalysisMode.RequirementsReviewAndTestCases ? 165 : 250;
      const reducerId = this.addNode(nodes, edges, {
        id: "review-reducer",
        label: "Reducer ревью требований",
        subtitle: "Склейка findings, conflicts и coverage map без raw-контекста",
        y,
        tone: "amber",
        parentIds: chunkParents.reviewParentIds,
      });
      const finalReviewId = this.addNode(nodes, edges, {
        id: "review-final-review",
        label: "Final artifact review",
        subtitle: "Проверка merged review, coverage ledger и unresolved conflicts",
        y,
        tone: "blue",
        parentIds: [reducerId],
      });
      const acceptanceId = this.addNode(nodes, edges, {
        id: "review-final-acceptance",
        label: "Final acceptance",
        subtitle: "Финальная приёмка компактного review artifact",
        y,
        tone: "violet",
        parentIds: [finalReviewId],
      });
      const artifactId = this.addNode(nodes, edges, {
        id: "review",
        label: "Ревью требований",
        subtitle: "Риски, пробелы, вопросы и проверяемость",
        y,
        tone: "blue",
        parentIds: [acceptanceId],
      });
      artifactNodeIds.push(artifactId);
    }

    if (input.mode !== AnalysisMode.RequirementsReview) {
      const y = input.mode === AnalysisMode.RequirementsReviewAndTestCases ? 335 : 250;
      const reducerId = this.addNode(nodes, edges, {
        id: "test-cases-reducer",
        label: "Reducer тест-кейсов",
        subtitle: "Дедупликация, traceability и объединение chunk outputs",
        y,
        tone: "amber",
        parentIds: chunkParents.testCasesParentIds,
      });
      const finalReviewId = this.addNode(nodes, edges, {
        id: "test-cases-final-review",
        label: "Final test cases review",
        subtitle: "Проверка дублей, критичных flows, QA wording и custom fields",
        y,
        tone: "green",
        parentIds: [reducerId],
      });
      const acceptanceId = this.addNode(nodes, edges, {
        id: "test-cases-final-acceptance",
        label: "Final acceptance",
        subtitle: "Приёмка compact test cases artifact с source ledger",
        y,
        tone: "violet",
        parentIds: [finalReviewId],
      });
      const artifactId = this.addNode(nodes, edges, {
        id: "test-cases",
        label: "Тест-кейсы",
        subtitle: "QA-сценарии с предусловиями и ожидаемым результатом",
        y,
        tone: "green",
        parentIds: [acceptanceId],
      });
      artifactNodeIds.push(artifactId);
    }

    return artifactNodeIds.length > 0 ? artifactNodeIds : [input.parentId];
  }

  addPublicationNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    artifactNodeIds: readonly string[],
    dto: PreviewAnalysisPipelineDto,
    mode: AnalysisMode,
  ): string[] {
    const publicationNodeIds: string[] = [];
    const publicationInputs = [...artifactNodeIds];

    if (dto.populateTrackerTask === true) {
      const id = this.addPublicationNode(nodes, edges, {
        id: "tracker-publication",
        label: "Запись в Tracker",
        subtitle: "SOVA свяжет итог с исходной задачей",
        y: 120,
        parentIds: artifactNodeIds,
      });
      publicationNodeIds.push(id);
    }

    if (dto.wikiDocumentation?.writeConsent === true) {
      const wikiSummaryChunksId = this.addNode(nodes, edges, {
        id: "qa-summary-wiki-chunks",
        label: "QA summary Wiki chunks",
        subtitle: "Отдельный поток: о чём Epic и что QA должен понять перед review",
        x: 2520,
        y: 250,
        tone: "blue",
        parentIds: artifactNodeIds,
      });
      const wikiSummaryReducerId = this.addNode(nodes, edges, {
        id: "qa-summary-wiki-reducer",
        label: "QA summary Wiki reducer",
        subtitle: "Компактная summary-дока без свалки Tracker-ссылок",
        x: 2580,
        y: 250,
        tone: "amber",
        parentIds: [wikiSummaryChunksId],
      });
      const businessDocsChunksId = this.addNode(nodes, edges, {
        id: "business-documentation-chunks",
        label: "Business documentation chunks",
        subtitle: "Отдельный поток продуктовой/системной логики",
        x: 2520,
        y: 380,
        tone: "blue",
        parentIds: artifactNodeIds,
      });
      const businessDocsReducerId = this.addNode(nodes, edges, {
        id: "business-documentation-reducer",
        label: "Business documentation reducer",
        subtitle: "Продуктовая логика, состояния, правила, данные и интеграции",
        x: 2580,
        y: 380,
        tone: "amber",
        parentIds: [businessDocsChunksId],
      });
      const businessFinalReviewId = this.addNode(nodes, edges, {
        id: "business-documentation-final-review",
        label: "Business docs final review",
        subtitle: "Проверка, что документация не копирует review findings механически",
        x: 2720,
        y: 380,
        tone: "violet",
        parentIds: [businessDocsReducerId],
      });
      const id = this.addPublicationNode(nodes, edges, {
        id: "wiki-publication",
        label: "Документация Wiki",
        subtitle: "Раздельные QA summary и business/product documentation",
        y: 250,
        parentIds: [wikiSummaryReducerId, businessFinalReviewId],
      });
      publicationNodeIds.push(id);
    }

    if (
      dto.publishTestCasesToTms === true &&
      mode !== AnalysisMode.RequirementsReview
    ) {
      const id = this.addPublicationNode(nodes, edges, {
        id: "tms-publication",
        label: "Публикация в TMS",
        subtitle: "Тест-кейсы попадут в sandbox SOVA",
        y: dto.wikiDocumentation?.writeConsent === true ? 510 : 380,
        parentIds: publicationInputs,
      });
      publicationNodeIds.push(id);
    }

    return publicationNodeIds;
  }

  private addNode(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: Readonly<{
      id: string;
      label: string;
      subtitle: string;
      y: number;
      parentIds: readonly string[];
      tone: AnalysisPipelineDraftNodeTone;
      x?: number;
    }>,
  ): string {
    nodes.push({
      id: input.id,
      label: input.label,
      subtitle: input.subtitle,
      x: input.x ?? 2400,
      y: input.y,
      kind: "artifact",
      tone: input.tone,
    });
    input.parentIds.forEach((parentId) =>
      edges.push({
        id: `${parentId}->${input.id}`,
        from: parentId,
        to: input.id,
        label: null,
      }),
    );
    return input.id;
  }

  private addPublicationNode(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    input: Readonly<{
      id: string;
      label: string;
      subtitle: string;
      y: number;
      parentIds: readonly string[];
    }>,
  ): string {
    nodes.push({
      id: input.id,
      label: input.label,
      subtitle: input.subtitle,
      x: 2860,
      y: input.y,
      kind: "publication",
      tone: "violet",
    });
    input.parentIds.forEach((parentId) =>
      edges.push({
        id: `${parentId}->${input.id}`,
        from: parentId,
        to: input.id,
        label: null,
      }),
    );
    return input.id;
  }
}
