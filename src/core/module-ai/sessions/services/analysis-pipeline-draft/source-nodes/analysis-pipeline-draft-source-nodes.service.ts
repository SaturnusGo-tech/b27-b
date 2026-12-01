import { Injectable } from "@nestjs/common";

import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
  AnalysisPipelineDraftNodeTone,
} from "../../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";

@Injectable()
export class AnalysisPipelineDraftSourceNodesService {
  addTaskSourceNodes(
    nodes: AnalysisPipelineDraftNode[],
    edges: AnalysisPipelineDraftEdge[],
    task: TrackerIssueSnapshot,
    x: number,
    taskY: number,
  ): string[] {
    const sourceNodes: string[] = [];
    const sourceItems: Array<Readonly<{
      id: string;
      kind: AnalysisPipelineDraftNode["kind"];
      label: string;
      subtitle: string;
      tone: AnalysisPipelineDraftNodeTone;
    }>> = [];
    const imageAttachmentsCount = task.attachments.filter((attachment) =>
      this.isImageAttachment(attachment.name, attachment.contentType),
    ).length;
    const inlineImagesCount = this.countInlineImages([
      task.description,
      ...task.comments.map((comment) => comment.text),
    ]);

    if (task.comments.length > 0) {
      sourceItems.push({
        id: `comments-${task.key}`,
        kind: "comment",
        label: "Комментарии",
        subtitle: `Собрано комментариев: ${task.comments.length}`,
        tone: "green",
      });
    }

    if (task.attachments.length > 0) {
      sourceItems.push({
        id: `attachments-${task.key}`,
        kind: "attachment",
        label: "Вложения",
        subtitle:
          imageAttachmentsCount > 0
            ? `Файлов: ${task.attachments.length} · картинок: ${imageAttachmentsCount}`
            : `Файлов: ${task.attachments.length}`,
        tone: "violet",
      });
    }

    if (inlineImagesCount > 0) {
      sourceItems.push({
        id: `images-${task.key}`,
        kind: "image",
        label: "Картинки",
        subtitle: `Найдено в описании/комментариях: ${inlineImagesCount}`,
        tone: "violet",
      });
    }

    if (task.historySignals.length > 0) {
      sourceItems.push({
        id: `history-${task.key}`,
        kind: "history",
        label: "История",
        subtitle: `Важных изменений: ${task.historySignals.length}`,
        tone: "amber",
      });
    }

    sourceItems.forEach((source, index) => {
      const y = taskY + (index - (sourceItems.length - 1) / 2) * 78;
      nodes.push({
        id: source.id,
        kind: source.kind,
        tone: source.tone,
        label: source.label,
        subtitle: source.subtitle,
        x,
        y,
      });
      edges.push({
        id: `task-${task.key}->${source.id}`,
        from: `task-${task.key}`,
        to: source.id,
        label: null,
      });
      sourceNodes.push(source.id);
    });

    return sourceNodes;
  }

  private isImageAttachment(name: string, contentType: string | null): boolean {
    if (contentType?.toLowerCase().startsWith("image/")) return true;
    return /\.(png|jpe?g|gif|webp|svg)$/i.test(name);
  }

  private countInlineImages(values: readonly string[]): number {
    const urls = new Set<string>();
    const markdownImagePattern = /!\[[^\]]*]\(([^)\s]+)[^)]*\)/gi;
    const htmlImagePattern = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
    const directImagePattern = /https?:\/\/[^\s)"']+\.(?:png|jpe?g|gif|webp|svg)(?:\?[^\s)"']*)?/gi;

    for (const value of values) {
      for (const pattern of [markdownImagePattern, htmlImagePattern, directImagePattern]) {
        pattern.lastIndex = 0;
        let match = pattern.exec(value);

        while (match) {
          const url = match[1] ?? match[0];
          urls.add(url.trim());
          match = pattern.exec(value);
        }
      }
    }

    return urls.size;
  }
}
