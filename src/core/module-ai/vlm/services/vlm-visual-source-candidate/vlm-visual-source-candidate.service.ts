import { createHash } from "node:crypto";
import { basename, extname } from "node:path";

import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type { TrackerIssueSnapshot } from "../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type { VlmVisualSourceCandidate } from "../../types/vlm-visual-source/vlm-visual-source.types";

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"] as const;
const IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

type InlineVisualSourceKind = "description" | "comment";

type InlineImageReference = Readonly<{
  url: string;
  name: string;
  contentType: string | null;
  sourceKind: InlineVisualSourceKind;
  ownerIndex: number | null;
  contextLabel: string;
  contextText: string | null;
}>;

const INLINE_CONTEXT_RADIUS_CHARS = 700;
const INLINE_CONTEXT_MAX_CHARS = 1200;

@Injectable()
export class VlmVisualSourceCandidateService {
  public constructor(private readonly config: AppConfigService) {}

  collect(
    tasks: readonly TrackerIssueSnapshot[],
  ): readonly VlmVisualSourceCandidate[] {
    if (!this.config.vlm.enabled) return [];

    const candidates: VlmVisualSourceCandidate[] = [];
    const seen = new Set<string>();

    for (const task of tasks) {
      for (const attachment of task.attachments) {
        if (
          !this.isSupportedImage(
            attachment.name,
            attachment.contentType,
            attachment.url,
          )
        ) {
          continue;
        }

        const keys = this.dedupeKeys(attachment.url, attachment.id);
        if (keys.some((key) => seen.has(key))) continue;
        keys.forEach((key) => seen.add(key));

        candidates.push({
          sourceId: `visual:${task.key}:attachment:${attachment.id ?? this.shortHash(attachment.url)}`,
          parentSourceId: task.sourceId,
          taskKey: task.key,
          sourceType: this.sourceTypeForName(attachment.name),
          url: attachment.url,
          name: attachment.name,
          contentType: attachment.contentType,
          declaredSizeBytes: attachment.size,
          contextLabel: "вложение задачи",
          contextText: null,
        });

        if (candidates.length >= this.config.vlm.maxImagesPerScope) {
          return candidates;
        }
      }

      for (const inlineImage of this.collectInlineImages(task)) {
        const keys = this.dedupeKeys(inlineImage.url, null);
        if (keys.some((key) => seen.has(key))) continue;
        keys.forEach((key) => seen.add(key));

        candidates.push({
          sourceId: this.inlineSourceId(task.key, inlineImage),
          parentSourceId: task.sourceId,
          taskKey: task.key,
          sourceType:
            inlineImage.sourceKind === "description"
              ? "description_image"
              : "comment_image",
          url: inlineImage.url,
          name: inlineImage.name,
          contentType: inlineImage.contentType,
          declaredSizeBytes: null,
          contextLabel: inlineImage.contextLabel,
          contextText: inlineImage.contextText,
        });

        if (candidates.length >= this.config.vlm.maxImagesPerScope) {
          return candidates;
        }
      }
    }

    return candidates;
  }

  private isSupportedImage(
    name: string,
    contentType: string | null,
    url: string | null = null,
  ): boolean {
    const mime = contentType?.split(";")[0]?.trim().toLowerCase();
    if (mime && IMAGE_MIME_TYPES.has(mime)) return true;

    const normalized = name.trim().toLowerCase();
    if (IMAGE_EXTENSIONS.some((extension) => normalized.endsWith(extension))) {
      return true;
    }

    return url ? this.hasImageExtension(url) : false;
  }

  private collectInlineImages(
    task: TrackerIssueSnapshot,
  ): readonly InlineImageReference[] {
    const references: InlineImageReference[] = [
      ...this.extractInlineImages(task, task.description, "description", null),
    ];

    task.comments.forEach((comment, index) => {
      references.push(
        ...this.extractInlineImages(task, comment.text, "comment", index + 1),
      );
    });

    return references;
  }

  private extractInlineImages(
    task: TrackerIssueSnapshot,
    text: string,
    sourceKind: InlineVisualSourceKind,
    ownerIndex: number | null,
  ): readonly InlineImageReference[] {
    if (!text.trim()) return [];

    const references: InlineImageReference[] = [];
    const push = (
      rawUrl: string,
      rawName: string | null,
      explicitImageSyntax: boolean,
      matchIndex: number | null,
    ): void => {
      const url = this.normalizeInlineImageUrl(rawUrl, task);
      if (!url) return;
      if (!explicitImageSyntax && !this.hasImageExtension(url)) return;

      references.push({
        url,
        name: this.inlineImageName(url, rawName, sourceKind, references.length + 1),
        contentType: this.contentTypeFromUrl(url),
        sourceKind,
        ownerIndex,
        contextLabel: sourceKind === "description"
          ? "описание задачи"
          : `комментарий ${ownerIndex ?? "без номера"}`,
        contextText: this.inlineContextWindow(text, matchIndex),
      });
    };

    for (const match of text.matchAll(/!\[([^\]]*)]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g)) {
      push(match[2] ?? "", match[1] ?? null, true, match.index ?? null);
    }

    for (const match of text.matchAll(/<img\b[^>]*>/gi)) {
      const tag = match[0];
      const src = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const alt = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      push(
        src?.[1] ?? src?.[2] ?? src?.[3] ?? "",
        alt?.[1] ?? alt?.[2] ?? alt?.[3] ?? null,
        true,
        match.index ?? null,
      );
    }

    for (const match of text.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
      push(match[0], null, false, match.index ?? null);
    }

    return references;
  }

  private inlineContextWindow(
    text: string,
    matchIndex: number | null,
  ): string | null {
    const normalized = text.replace(/\s+/g, " ").trim();
    if (!normalized) return null;

    if (matchIndex === null) {
      return normalized.slice(0, INLINE_CONTEXT_MAX_CHARS);
    }

    const left = Math.max(0, matchIndex - INLINE_CONTEXT_RADIUS_CHARS);
    const right = Math.min(text.length, matchIndex + INLINE_CONTEXT_RADIUS_CHARS);
    const window = text.slice(left, right).replace(/\s+/g, " ").trim();

    return window.length > INLINE_CONTEXT_MAX_CHARS
      ? window.slice(0, INLINE_CONTEXT_MAX_CHARS).trim()
      : window || null;
  }

  private sourceTypeForName(name: string): VlmVisualSourceCandidate["sourceType"] {
    const normalized = name.toLowerCase();
    if (normalized.includes("screenshot") || normalized.includes("скрин")) {
      return "screenshot";
    }
    if (normalized.includes("diagram") || normalized.includes("schema")) {
      return "diagram";
    }
    return "image_attachment";
  }

  private normalizeInlineImageUrl(
    value: string,
    task: TrackerIssueSnapshot,
  ): string | null {
    const raw = this.decodeHtmlEntities(value)
      .trim()
      .replace(/[.,;:!?]+$/g, "");
    if (!raw) return null;
    if (/^(data|blob|file|javascript|mailto):/i.test(raw)) return null;

    try {
      const issueUrl = new URL(task.browserUrl ?? "", this.config.visualTrace.trackerWebBaseUrl);
      const parsed =
        raw.startsWith("//")
          ? new URL(`https:${raw}`)
          : new URL(raw, issueUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return null;
      }
      parsed.hash = "";
      return parsed.toString();
    } catch {
      return null;
    }
  }

  private inlineImageName(
    url: string,
    rawName: string | null,
    sourceKind: InlineVisualSourceKind,
    index: number,
  ): string {
    const nameFromUrl = this.basenameFromUrl(url);
    if (nameFromUrl) return nameFromUrl;

    const cleanedName = rawName?.trim().replace(/\s+/g, " ");
    if (cleanedName) return cleanedName.slice(0, 96);

    return sourceKind === "description"
      ? `description-image-${index}.img`
      : `comment-image-${index}.img`;
  }

  private basenameFromUrl(url: string): string | null {
    try {
      const parsed = new URL(url);
      const name = decodeURIComponent(basename(parsed.pathname)).trim();
      return name && name !== "/" ? name : null;
    } catch {
      return null;
    }
  }

  private hasImageExtension(value: string): boolean {
    const extension = this.extensionFromUrl(value);
    return IMAGE_EXTENSIONS.some((imageExtension) => imageExtension === extension);
  }

  private contentTypeFromUrl(value: string): string | null {
    const extension = this.extensionFromUrl(value);
    if (extension === ".png") return "image/png";
    if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
    if (extension === ".webp") return "image/webp";
    return null;
  }

  private extensionFromUrl(value: string): string {
    try {
      return extname(new URL(value).pathname).toLowerCase();
    } catch {
      return extname(value).toLowerCase();
    }
  }

  private decodeHtmlEntities(value: string): string {
    return value
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;/g, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">");
  }

  private inlineSourceId(
    taskKey: string,
    reference: InlineImageReference,
  ): string {
    const digest = this.shortHash(
      `${reference.sourceKind}\u0000${reference.ownerIndex ?? 0}\u0000${reference.url}`,
    );

    return `visual:${taskKey}:${reference.sourceKind}:${reference.ownerIndex ?? 0}:${digest}`;
  }

  private shortHash(value: string): string {
    return createHash("sha256").update(value).digest("hex").slice(0, 16);
  }

  private dedupeKeys(url: string, attachmentId: string | null): readonly string[] {
    const keys = new Set<string>();
    if (attachmentId) keys.add(`id:${attachmentId}`);

    try {
      const parsed = new URL(url);
      parsed.hash = "";
      keys.add(`url:${parsed.toString()}`);
    } catch {
      keys.add(`url:${url.trim()}`);
    }

    return [...keys];
  }
}
