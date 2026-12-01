import { Injectable } from "@nestjs/common";

import type { TrackerIssueSnapshot } from "../../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";

export type DocumentationBindingPreview = Readonly<{ documentationUrl: string }>;

export type ReaderFamily = "pdf" | "spreadsheet" | "word" | "text" | "html";

export type PipelineDraftToolStatsInput = Readonly<{
  tasks: readonly TrackerIssueSnapshot[];
  documentationBindings: readonly DocumentationBindingPreview[];
}>;

export type PipelineDraftToolStats = Readonly<{
  imageCount: number;
  readerFamilies: ReadonlySet<ReaderFamily>;
  figmaLinks: number;
  miroLinks: number;
  wikiLinks: number;
}>;

@Injectable()
export class AnalysisPipelineDraftToolStatsService {
  public collect(input: PipelineDraftToolStatsInput): PipelineDraftToolStats {
    const readerFamilies = new Set<ReaderFamily>();
    const links = new Set<string>();
    let imageCount = 0;

    for (const task of input.tasks) {
      const textSources = [
        task.description,
        ...task.comments.map((comment) => comment.text),
      ];
      imageCount += this.countInlineImages(textSources);
      this.extractLinks(textSources).forEach((link) => links.add(link));

      for (const attachment of task.attachments) {
        if (this.isImage(attachment.name, attachment.contentType)) {
          imageCount += 1;
          continue;
        }
        this.addReaderFamily(readerFamilies, attachment.name, attachment.contentType);
      }
    }

    for (const binding of input.documentationBindings) {
      links.add(binding.documentationUrl);
      this.addReaderFamily(readerFamilies, binding.documentationUrl, null);
    }
    links.forEach((link) => this.addReaderFamily(readerFamilies, link, null));

    return {
      imageCount,
      readerFamilies,
      figmaLinks: this.countMatchingLinks(links, /figma\.com/i),
      miroLinks: this.countMatchingLinks(links, /miro\.com/i),
      wikiLinks: this.countMatchingLinks(links, /(?:\/workspace\/documents\/|\/wiki\/)/i),
    };
  }

  private addReaderFamily(
    families: Set<ReaderFamily>,
    nameOrUrl: string,
    contentType: string | null,
  ): void {
    const family = this.readerFamily(nameOrUrl, contentType);
    if (family) families.add(family);
  }

  private readerFamily(
    nameOrUrl: string,
    contentType: string | null,
  ): ReaderFamily | null {
    const value = `${nameOrUrl} ${contentType ?? ""}`.toLowerCase();
    if (/\.(pdf)(?:[?#]|$)|application\/pdf/.test(value)) return "pdf";
    if (/\.(xlsx?|csv)(?:[?#]|$)|spreadsheet|excel|text\/csv/.test(value)) {
      return "spreadsheet";
    }
    if (/\.(docx?)(?:[?#]|$)|wordprocessingml|msword/.test(value)) {
      return "word";
    }
    if (/\.(md|txt)(?:[?#]|$)|markdown|text\/plain/.test(value)) {
      return "text";
    }
    if (/(?:\/workspace\/documents\/|\/wiki\/)|\.html?(?:[?#]|$)|text\/html/.test(value)) {
      return "html";
    }
    return null;
  }

  private isImage(name: string, contentType: string | null): boolean {
    if (contentType?.toLowerCase().startsWith("image/")) return true;
    return /\.(png|jpe?g|gif|webp|svg)$/i.test(name);
  }

  private countInlineImages(values: readonly string[]): number {
    return this.extractLinks(values).filter((link) =>
      this.isImage(link, null),
    ).length;
  }

  private extractLinks(values: readonly string[]): string[] {
    const links = new Set<string>();
    const pattern = /https?:\/\/[^\s)"'<]+/gi;

    for (const value of values) {
      pattern.lastIndex = 0;
      let match = pattern.exec(value);
      while (match) {
        links.add(match[0].trim());
        match = pattern.exec(value);
      }
    }

    return [...links];
  }

  private countMatchingLinks(
    links: ReadonlySet<string>,
    pattern: RegExp,
  ): number {
    return [...links].filter((link) => pattern.test(link)).length;
  }
}
