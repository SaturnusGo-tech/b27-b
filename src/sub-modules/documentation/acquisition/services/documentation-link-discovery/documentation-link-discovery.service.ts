import { createHash } from "node:crypto";

import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type {
  DocumentationLinkDecision,
  DocumentationLinkDiscoveryInput,
  DocumentationLinkDiscoveryResult,
  DocumentationLinkOrigin,
  DocumentationLinkTextSource,
} from "../../types/documentation-link/documentation-link.types";
import type { NormalizedDocumentationBinding } from "../../types/documentation-binding/documentation-binding.types";
import type { DocumentationSourceKind } from "../../types/documentation/documentation.types";
import { DocumentationSourceClassifierService } from "../documentation-source-classifier/documentation-source-classifier.service";

type LinkCandidate = Readonly<{
  url: string;
  label: string | null;
  context: string;
  source: DocumentationLinkTextSource;
}>;

type ScoredLinkCandidate = LinkCandidate &
  Readonly<{
    canonicalUrl: string;
    sourceKind: DocumentationSourceKind;
    score: number;
    threshold: number;
    reason: string;
  }>;

const STRONG_DOCUMENTATION_KEYWORDS = [
  "api",
  "openapi",
  "swagger",
  "schema",
  "contract",
  "endpoint",
  "request",
  "response",
  "payload",
  "psp",
  "payment",
  "receipt",
  "fiscal",
  "integration",
  "докум",
  "спецификац",
  "интеграц",
  "контракт",
  "схем",
  "эндпоинт",
  "запрос",
  "ответ",
  "платеж",
  "чек",
  "фискал",
  "правил",
  "требован",
] as const;

const WEAK_NAVIGATION_KEYWORDS = [
  "login",
  "logout",
  "signin",
  "signup",
  "search",
  "profile",
  "settings",
  "edit",
  "history",
  "comments",
  "attachments",
  "calendar",
  "jira",
] as const;

const IMAGE_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
]);

@Injectable()
export class DocumentationLinkDiscoveryService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly classifier: DocumentationSourceClassifierService,
  ) {}

  isEnabled(): boolean {
    return this.config.documentLimits.linkFollowEnabled;
  }

  discoverFollowUpBindings(
    input: DocumentationLinkDiscoveryInput,
  ): DocumentationLinkDiscoveryResult {
    if (!this.isEnabled()) {
      return { bindings: [], decisions: [] };
    }

    const existingUrls = new Set(
      input.existingBindings.map((binding) =>
        this.canonicalUrl(binding.documentationUrl),
      ),
    );
    const candidates = this.collectCandidates(input.sources, existingUrls);
    const selected: ScoredLinkCandidate[] = [];
    const decisions: DocumentationLinkDecision[] = [];
    const selectedUrls = new Set(existingUrls);

    for (const candidate of candidates) {
      const isSelected =
        candidate.score >= candidate.threshold &&
        selected.length < this.config.documentLimits.linkFollowMaxPerScope &&
        !selectedUrls.has(candidate.canonicalUrl);

      if (isSelected) {
        const sourceId = this.createSourceId(candidate, selected.length + 1);
        selected.push(candidate);
        selectedUrls.add(candidate.canonicalUrl);
        decisions.push(this.toDecision(candidate, true, sourceId));
        continue;
      }

      if (this.shouldExplainSkipped(candidate)) {
        decisions.push(this.toDecision(candidate, false, null));
      }
    }

    return {
      bindings: selected.map((candidate, index) =>
        this.toBinding(candidate, index + 1),
      ),
      decisions,
    };
  }

  private collectCandidates(
    sources: readonly DocumentationLinkTextSource[],
    existingUrls: ReadonlySet<string>,
  ): readonly ScoredLinkCandidate[] {
    const byUrl = new Map<string, ScoredLinkCandidate>();

    for (const source of sources) {
      const sourceCandidates = this.extractLinks(source)
        .map((candidate) => this.scoreCandidate(candidate))
        .filter((candidate): candidate is ScoredLinkCandidate =>
          Boolean(candidate),
        )
        .filter((candidate) => !existingUrls.has(candidate.canonicalUrl))
        .sort((left, right) => right.score - left.score)
        .slice(0, this.config.documentLimits.linkFollowMaxCandidatesPerSource);

      for (const candidate of sourceCandidates) {
        const previous = byUrl.get(candidate.canonicalUrl);
        if (!previous || candidate.score > previous.score) {
          byUrl.set(candidate.canonicalUrl, candidate);
        }
      }
    }

    return [...byUrl.values()].sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      return this.originWeight(right.source.origin) - this.originWeight(left.source.origin);
    });
  }

  private extractLinks(source: DocumentationLinkTextSource): readonly LinkCandidate[] {
    const text = source.text;
    if (!text.trim()) return [];

    const candidates: LinkCandidate[] = [];
    const seen = new Set<string>();

    this.extractMarkdownLinks(text, source, candidates, seen);
    this.extractHtmlLinks(text, source, candidates, seen);
    this.extractRawLinks(text, source, candidates, seen);

    return candidates;
  }

  private extractMarkdownLinks(
    text: string,
    source: DocumentationLinkTextSource,
    candidates: LinkCandidate[],
    seen: Set<string>,
  ): void {
    const pattern = /\[([^\]]{1,180})\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(text))) {
      this.pushCandidate(
        candidates,
        seen,
        source,
        match[2] ?? "",
        this.cleanLabel(match[1] ?? ""),
        text,
        match.index,
      );
    }
  }

  private extractHtmlLinks(
    text: string,
    source: DocumentationLinkTextSource,
    candidates: LinkCandidate[],
    seen: Set<string>,
  ): void {
    const pattern = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>(.*?)<\/a>/gis;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(text))) {
      this.pushCandidate(
        candidates,
        seen,
        source,
        match[1] ?? "",
        this.cleanLabel(match[2] ?? ""),
        text,
        match.index,
      );
    }
  }

  private extractRawLinks(
    text: string,
    source: DocumentationLinkTextSource,
    candidates: LinkCandidate[],
    seen: Set<string>,
  ): void {
    const pattern = /https?:\/\/[^\s<>"')]+/gi;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(text))) {
      this.pushCandidate(
        candidates,
        seen,
        source,
        match[0] ?? "",
        null,
        text,
        match.index,
      );
    }
  }

  private pushCandidate(
    candidates: LinkCandidate[],
    seen: Set<string>,
    source: DocumentationLinkTextSource,
    rawUrl: string,
    label: string | null,
    text: string,
    index: number,
  ): void {
    const url = this.resolveUrl(rawUrl, source.baseUrl);
    if (!url) return;

    const canonical = this.canonicalUrl(url);
    if (seen.has(canonical)) return;
    seen.add(canonical);

    candidates.push({
      url,
      label,
      context: this.contextAround(text, index),
      source,
    });
  }

  private scoreCandidate(candidate: LinkCandidate): ScoredLinkCandidate | null {
    const canonicalUrl = this.canonicalUrl(candidate.url);
    const parsed = this.parseUrl(candidate.url);
    if (!parsed) return null;
    if (this.isImageUrl(parsed)) return null;

    let sourceKind: DocumentationSourceKind;
    try {
      sourceKind = this.classifier.classify(candidate.url);
    } catch {
      return null;
    }

    let score = this.originWeight(candidate.source.origin);
    const reasons: string[] = [];
    const searchable = [
      candidate.url,
      parsed.hostname,
      parsed.pathname,
      candidate.label ?? "",
      candidate.context,
    ]
      .join(" ")
      .toLowerCase();

    const matchedKeywords = STRONG_DOCUMENTATION_KEYWORDS.filter((keyword) =>
      searchable.includes(keyword),
    ).slice(0, 5);

    if (matchedKeywords.length > 0) {
      score += matchedKeywords.length;
      reasons.push(`найдены признаки документации: ${matchedKeywords.join(", ")}`);
    }


    if (sourceKind === "wiki" || sourceKind === "tms" || sourceKind === "tracker") {
      score += 1;
      reasons.push(`источник распознан как ${sourceKind}`);
    }

    if (this.hasWeakNavigationSignal(searchable)) {
      score -= 4;
      reasons.push("похоже на навигационную или служебную ссылку");
    }

    const threshold =
      candidate.source.origin === "tracker_comment"
        ? this.config.documentLimits.linkFollowCommentMinScore
        : this.config.documentLimits.linkFollowMinScore;

    return {
      ...candidate,
      canonicalUrl,
      sourceKind,
      score,
      threshold,
      reason: reasons.length > 0
        ? reasons.join("; ")
        : "нет сильных признаков, что ссылка добавит обязательный контекст",
    };
  }

  private toBinding(
    candidate: ScoredLinkCandidate,
    ordinal: number,
  ): NormalizedDocumentationBinding {
    return {
      sourceId: this.createSourceId(candidate, ordinal),
      documentationUrl: candidate.url,
      sourceKind: candidate.sourceKind,
      trackerKey: candidate.source.trackerKey,
      trackerSourceId: candidate.source.trackerSourceId,
      trackerReference: candidate.source.trackerReference,
      sourceRole: "follow_up",
      discoveredFromSourceId: candidate.source.sourceId,
      discoveryOrigin: candidate.source.origin,
      discoveryReason: candidate.reason,
    };
  }

  private toDecision(
    candidate: ScoredLinkCandidate,
    selected: boolean,
    sourceId: string | null,
  ): DocumentationLinkDecision {
    return {
      selected,
      url: candidate.url,
      sourceKind: candidate.sourceKind,
      trackerKey: candidate.source.trackerKey,
      parentSourceId: candidate.source.sourceId,
      origin: candidate.source.origin,
      reason: candidate.reason,
      score: candidate.score,
      threshold: candidate.threshold,
      sourceId,
    };
  }

  private shouldExplainSkipped(candidate: ScoredLinkCandidate): boolean {
    if (candidate.score <= 0) return false;
    return candidate.score >= Math.max(1, candidate.threshold - 2);
  }

  private originWeight(origin: DocumentationLinkOrigin): number {
    if (origin === "tracker_description") return 2;
    if (origin === "documentation_source") return 2;
    return 0;
  }

  private createSourceId(candidate: ScoredLinkCandidate, ordinal: number): string {
    const hash = createHash("sha1")
      .update(candidate.canonicalUrl)
      .digest("hex")
      .slice(0, 8);
    const key = candidate.source.trackerKey.replace(/[^a-z0-9-]/gi, "-");
    return `doclink:${key}:${ordinal}:${hash}`;
  }

  private resolveUrl(rawUrl: string, baseUrl: string | null): string | null {
    const cleaned = rawUrl.trim().replace(/[.,;:!?]+$/g, "");
    if (!cleaned || /^mailto:|^javascript:/i.test(cleaned)) return null;

    try {
      const url = baseUrl ? new URL(cleaned, baseUrl) : new URL(cleaned);
      if (url.protocol !== "https:" && url.protocol !== "http:") return null;
      url.hash = "";
      return url.toString();
    } catch {
      return null;
    }
  }

  private canonicalUrl(rawUrl: string): string {
    try {
      const url = new URL(rawUrl);
      url.hash = "";
      if (url.pathname !== "/") {
        url.pathname = url.pathname.replace(/\/+$/g, "");
      }
      return url.toString().toLowerCase();
    } catch {
      return rawUrl.trim().toLowerCase();
    }
  }

  private parseUrl(rawUrl: string): URL | null {
    try {
      return new URL(rawUrl);
    } catch {
      return null;
    }
  }

  private contextAround(text: string, index: number): string {
    const start = Math.max(0, index - 180);
    const end = Math.min(text.length, index + 220);
    return text.slice(start, end).replace(/\s+/g, " ").trim();
  }

  private cleanLabel(value: string): string | null {
    const cleaned = value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return cleaned || null;
  }

  private isImageUrl(url: URL): boolean {
    const extension = url.pathname.match(/\.[a-z0-9]+$/i)?.[0]?.toLowerCase();
    return Boolean(extension && IMAGE_EXTENSIONS.has(extension));
  }


  private hasWeakNavigationSignal(searchable: string): boolean {
    return WEAK_NAVIGATION_KEYWORDS.some((keyword) =>
      searchable.includes(keyword),
    );
  }
}
