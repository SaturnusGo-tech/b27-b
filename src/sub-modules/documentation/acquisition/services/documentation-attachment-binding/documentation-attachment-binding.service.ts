import { Injectable } from "@nestjs/common";

import type { TrackerIssueSnapshot } from "../../../../../core/module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type { NormalizedDocumentationBinding } from "../../types/documentation-binding/documentation-binding.types";
import { DocumentationSourceClassifierService } from "../documentation-source-classifier/documentation-source-classifier.service";

const SUPPORTED_ATTACHMENT_EXTENSIONS = new Set([
  ".csv",
  ".docx",
  ".htm",
  ".html",
  ".md",
  ".pdf",
  ".txt",
  ".xlsx",
]);

const SUPPORTED_ATTACHMENT_MIME_TYPES = new Set([
  "application/csv",
  "application/markdown",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/xhtml+xml",
  "text/csv",
  "text/html",
  "text/markdown",
  "text/plain",
]);

@Injectable()
export class DocumentationAttachmentBindingService {
  public constructor(
    private readonly sourceClassifier: DocumentationSourceClassifierService,
  ) {}

  fromTrackerTasks(
    tasks: readonly TrackerIssueSnapshot[],
  ): readonly NormalizedDocumentationBinding[] {
    const output = new Map<string, NormalizedDocumentationBinding>();

    for (const task of tasks) {
      for (const [index, attachment] of task.attachments.entries()) {
        if (!this.isSupportedDocumentationAttachment(attachment)) continue;

        const dedupeKey = this.normalizeUrlKey(attachment.url);
        if (output.has(dedupeKey)) continue;

        output.set(dedupeKey, {
          sourceId: `doc:${task.key}:attachment:${attachment.id ?? index + 1}`,
          documentationUrl: attachment.url,
          displayName: attachment.name,
          sourceKind: this.sourceClassifier.classify(attachment.url),
          trackerKey: task.key,
          trackerSourceId: task.sourceId,
          trackerReference: task.key,
        });
      }
    }

    return [...output.values()];
  }

  private isSupportedDocumentationAttachment(
    attachment: TrackerIssueSnapshot["attachments"][number],
  ): boolean {
    const mime = this.normalizeMime(attachment.contentType);
    if (mime && SUPPORTED_ATTACHMENT_MIME_TYPES.has(mime)) {
      return true;
    }

    const extension = this.extension(attachment.name) || this.extension(attachment.url);

    return SUPPORTED_ATTACHMENT_EXTENSIONS.has(extension);
  }

  private normalizeMime(value: string | null): string {
    return String(value ?? "").toLowerCase().split(";")[0]?.trim() ?? "";
  }

  private extension(value: string): string {
    try {
      const pathname = new URL(value).pathname.toLowerCase();
      return pathname.match(/\.[a-z0-9]+$/)?.[0] ?? "";
    } catch {
      return value.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
    }
  }

  private normalizeUrlKey(rawUrl: string): string {
    try {
      const url = new URL(rawUrl);
      url.hash = "";
      return url.toString();
    } catch {
      return rawUrl.trim();
    }
  }
}
