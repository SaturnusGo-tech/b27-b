import { createHash } from "node:crypto";

import {
  SOURCE_EVIDENCE_FALLBACK_DOCUMENT_LABEL,
  SOURCE_EVIDENCE_HASH_ALGORITHM,
  SOURCE_EVIDENCE_HASH_HEX_LENGTH,
  SOURCE_EVIDENCE_ID_PREFIX,
  SOURCE_EVIDENCE_SEGMENT_MAX_CHARS,
  SOURCE_EVIDENCE_SEGMENT_MIN_CHARS,
} from "../../../constants/source-evidence/source-evidence.constants";
import type { SourceEvidenceKind } from "../../../types/source-evidence/model/source-evidence.types";

export abstract class SourceEvidenceTextSplittingBase {
  protected splitText(value: string): readonly string[] {
    return this.normalizeParagraphs(value)
      .filter((paragraph) => paragraph.length >= SOURCE_EVIDENCE_SEGMENT_MIN_CHARS)
      .flatMap((paragraph) => this.splitOversizedParagraph(paragraph));
  }

  protected normalizeParagraphs(value: string): readonly string[] {
    return value
      .replace(/\u0000/g, "")
      .replace(/\r\n?/g, "\n")
      .split(/\n\s*\n/g)
      .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
      .filter((paragraph) => paragraph.length > 0);
  }

  protected splitOversizedParagraph(paragraph: string): readonly string[] {
    if (paragraph.length <= SOURCE_EVIDENCE_SEGMENT_MAX_CHARS) {
      return [paragraph];
    }

    const words = paragraph.split(/\s+/g);
    const fragments: string[] = [];
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;

      if (candidate.length <= SOURCE_EVIDENCE_SEGMENT_MAX_CHARS) {
        current = candidate;
        continue;
      }

      this.pushChunk(fragments, current);

      if (word.length <= SOURCE_EVIDENCE_SEGMENT_MAX_CHARS) {
        current = word;
        continue;
      }

      const pieces = this.splitLongToken(word);
      fragments.push(...pieces.slice(0, -1));
      current = pieces.at(-1) ?? "";
    }

    this.pushChunk(fragments, current);
    return fragments;
  }

  protected splitLongToken(token: string): readonly string[] {
    const pieces: string[] = [];

    for (let offset = 0; offset < token.length; offset += SOURCE_EVIDENCE_SEGMENT_MAX_CHARS) {
      pieces.push(token.slice(offset, offset + SOURCE_EVIDENCE_SEGMENT_MAX_CHARS));
    }

    return pieces;
  }

  protected pushChunk(target: string[], value: string): void {
    const normalized = value.replace(/\s+/g, " ").trim();

    if (normalized.length >= SOURCE_EVIDENCE_SEGMENT_MIN_CHARS) {
      target.push(normalized);
    }
  }

  protected createEvidenceId(
    sourceId: string,
    evidenceKind: SourceEvidenceKind,
    index: number,
    quote: string,
  ): string {
    const digest = createHash(SOURCE_EVIDENCE_HASH_ALGORITHM)
      .update(`${sourceId}\u0000${evidenceKind}\u0000${index}\u0000${quote}`)
      .digest("hex")
      .slice(0, SOURCE_EVIDENCE_HASH_HEX_LENGTH);

    return `${SOURCE_EVIDENCE_ID_PREFIX}:${digest}`;
  }

  protected resolveDocumentLabel(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return SOURCE_EVIDENCE_FALLBACK_DOCUMENT_LABEL;
    }
  }

  protected resolveCommentLabel(key: string, author: string | null): string {
    return author ? `${key} · комментарий · ${author}` : `${key} · комментарий`;
  }

  protected resolveHistorySignalLabel(
    key: string,
    field: string,
    severity: string,
  ): string {
    return `${key} · история изменений · ${field} · ${severity}`;
  }

  protected normalizeHref(value: string | null): string | null {
    if (!value) {
      return null;
    }

    try {
      const url = new URL(value);

      return url.protocol === "http:" || url.protocol === "https:"
        ? url.toString()
        : null;
    } catch {
      return null;
    }
}

}
