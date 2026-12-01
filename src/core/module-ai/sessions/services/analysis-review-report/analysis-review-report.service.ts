import { Injectable } from "@nestjs/common";
import { Buffer } from "node:buffer";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import type {
  AnalysisResultArtifact,
  AnalysisScopeResultArtifact,
} from "../../../analysis/types/analysis-result/analysis-result.types";
import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
  RequirementsReviewFindingSection,
} from "../../../analysis/types/requirements-review/requirements-review.types";
import type { AnalysisSessionRecord } from "../../types/analysis-session/analysis-session.types";
import { AnalysisSessionReadService } from "../analysis-session-read/analysis-session-read.service";
import { AnalysisSessionResultService } from "../analysis-session-result/analysis-session-result.service";

type ReviewSectionDescriptor = Readonly<{
  key: RequirementsReviewFindingSection;
  title: string;
  items: readonly RequirementsFinding[];
}>;

type FlatReviewFinding = Readonly<{
  sectionKey: RequirementsReviewFindingSection;
  sectionTitle: string;
  item: RequirementsFinding;
}>;

type ReportCounters = Readonly<{
  findings: number;
  highPriorityFindings: number;
  questions: number;
}>;

@Injectable()
export class AnalysisReviewReportService {
  public constructor(
    private readonly readService: AnalysisSessionReadService,
    private readonly resultService: AnalysisSessionResultService,
    private readonly config: AppConfigService,
  ) {}

  async generatePdf(sessionId: string, userId: string): Promise<Buffer> {
    const [session, result] = await Promise.all([
      this.readService.get(sessionId, userId),
      this.resultService.get(sessionId, userId),
    ]);

    if (!this.hasReview(result)) {
      throw new DomainValidationError(
        "ANALYSIS_REVIEW_REPORT_EMPTY",
        "Requirements review is not available for this analysis session",
        { sessionId },
      );
    }

    return this.renderPdf(this.renderHtml(session, result));
  }

  public fileName(sessionId: string): string {
    return `sova-review-${sessionId}.pdf`;
  }

  private async renderPdf(html: string): Promise<Buffer> {
    let browser: import("playwright").Browser | null = null;

    try {
      browser = await this.launchPdfBrowser();
      const page = await browser.newPage({
        viewport: { width: 1280, height: 1800 },
        deviceScaleFactor: 1,
      });
      await page.setContent(html, { waitUntil: "load" });
      return await page.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: false,
        margin: {
          top: "16mm",
          right: "14mm",
          bottom: "16mm",
          left: "14mm",
        },
      });
    } catch (error) {
      throw new ExternalSourceError(
        "ANALYSIS_REVIEW_REPORT_RENDER_FAILED",
        "Failed to render requirements review PDF report",
        undefined,
        error instanceof Error ? { cause: error } : undefined,
      );
    } finally {
      await browser?.close().catch(() => undefined);
    }
  }

  private async launchPdfBrowser(): Promise<import("playwright").Browser> {
    const options = this.browserLaunchOptions();

    try {
      return await chromium.launch(options);
    } catch (error) {
      if (options?.executablePath) {
        return chromium.launch({
          ...options,
          chromiumSandbox: false,
        });
      }

      throw error;
    }
  }

  private browserLaunchOptions(): Parameters<typeof chromium.launch>[0] {
    const executablePath = this.resolveChromiumExecutablePath();
    const baseOptions = {
      headless: true,
      env: process.env,
      args: [
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-features=Translate",
      ],
    };

    if (!executablePath) {
      return {
        ...baseOptions,
        chromiumSandbox: false,
      };
    }

    return {
      ...baseOptions,
      executablePath,
      chromiumSandbox: true,
    };
  }

  private resolveChromiumExecutablePath(): string | undefined {
    const configured = this.config.visualTrace.chromiumExecutablePath;
    if (configured) {
      return existsSync(configured) ? configured : undefined;
    }

    return this.chromiumExecutableCandidates().find((candidate) =>
      existsSync(candidate),
    );
  }

  private chromiumExecutableCandidates(): readonly string[] {
    return [chromium.executablePath()];
  }

  private renderHtml(
    session: AnalysisSessionRecord,
    result: AnalysisResultArtifact,
  ): string {
    const scopes = result.scopes.filter((scope) => scope.requirementsReview);
    const generatedAt = this.formatDate(result.generatedAt);
    const title = this.firstNonEmpty(
      session.request.displayName,
      scopes[0]?.trackerTitle,
      scopes[0]?.trackerKey,
      "Review требований",
    );

    return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>${this.escape(title)} · SOVA Review</title>
  <style>
    ${this.styles()}
  </style>
</head>
<body>
  ${this.renderReportHeader(title, generatedAt, scopes, result)}
  ${scopes
    .map((scope) =>
      this.renderScope(scope, { showHeader: scopes.length > 1 }),
    )
    .join("")}
</body>
</html>`;
  }

  private renderReportHeader(
    title: string,
    generatedAt: string,
    scopes: readonly AnalysisScopeResultArtifact[],
    result: AnalysisResultArtifact,
  ): string {
    const primaryScope = scopes[0] ?? null;
    const counters = this.countReportItems(scopes);
    const heading = this.resolveReportHeading(primaryScope, scopes.length);
    const sourceLabel = this.resolveReportSourceLabel(primaryScope, scopes.length);
    const sourceTitle = primaryScope
      ? this.firstNonEmpty(
          primaryScope.trackerTitle,
          primaryScope.trackerKey,
          primaryScope.trackerReference,
        )
      : title;

    return `<header class="report-header">
  <div class="report-title">
    <p>${this.escape(heading.kicker)}</p>
    <h1>${this.escape(heading.title)}</h1>
  </div>
  <div class="report-source">
    <span>${this.escape(sourceLabel)}</span>
    <strong>${primaryScope ? this.renderMaybeLink(sourceTitle, primaryScope.trackerReference) : this.escape(sourceTitle)}</strong>
  </div>
  <div class="report-meta">
    <span>${this.escape(generatedAt)}</span>
    <span>${counters.findings} замечаний</span>
    <span>${counters.highPriorityFindings} важных</span>
    <span>${counters.questions} вопросов</span>
  </div>
  ${this.renderReportLinks(result)}
</header>`;
  }

  private renderScope(
    scope: AnalysisScopeResultArtifact,
    options: Readonly<{ showHeader: boolean }>,
  ): string {
    const review = scope.requirementsReview;
    if (!review) return "";

    return `<section class="section scope">
  ${options.showHeader ? `<div class="scope-header">
    <div>
      <p class="eyebrow">${this.escape(scope.trackerKey)}</p>
      <h2>${this.escape(this.firstNonEmpty(scope.trackerTitle, scope.trackerReference, scope.trackerKey))}</h2>
    </div>
    ${scope.trackerReference ? this.renderLink("Открыть источник", scope.trackerReference) : ""}
  </div>` : ""}

  ${this.renderBrief(review)}
  ${this.renderFindings(review)}
  ${this.renderQuestions(review.questions)}
</section>`;
  }

  private resolveReportHeading(
    scope: AnalysisScopeResultArtifact | null,
    scopesCount: number,
  ): Readonly<{ title: string; kicker: string }> {
    if (scopesCount > 1) {
      return {
        title: "Review требований",
        kicker: `Набор задач · ${scopesCount} источников`,
      };
    }

    if (scope && this.isProjectScope(scope)) {
      return {
        title: "Review требований",
        kicker: "Проект Tracker",
      };
    }

    return {
      title: "Review требований",
      kicker: "Задача Tracker",
    };
  }

  private resolveReportSourceLabel(
    scope: AnalysisScopeResultArtifact | null,
    scopesCount: number,
  ): string {
    if (scopesCount > 1) return "Основной источник";
    if (scope && this.isProjectScope(scope)) return "Проект";

    return "Задача";
  }

  private isProjectScope(scope: AnalysisScopeResultArtifact): boolean {
    return (
      scope.trackerReference.includes("/pages/projects/") ||
      !/^[A-Z][A-Z0-9]+-\d+$/.test(scope.trackerKey)
    );
  }

  private renderReportLinks(result: AnalysisResultArtifact): string {
    const links = [
      this.resolveTestExportUrl(result)
        ? this.renderLink("Тест-кейсы", this.resolveTestExportUrl(result))
        : "",
      this.resolveWikiUrl(result)
        ? this.renderLink("Документация в Wiki", this.resolveWikiUrl(result))
        : "",
    ].filter((link) => link.length > 0);

    return links.length > 0
      ? `<div class="report-links">${links.join("")}</div>`
      : "";
  }

  private renderBrief(review: RequirementsReviewArtifact): string {
    const lead = this.cleanSummaryText(review.executiveSummary);
    const rows = [
      this.renderBriefRow("Цель", [review.taskSummary.goal], 1),
      this.renderBriefRow("QA-фокус", review.taskSummary.qaFocus, 5),
      this.renderBriefRow("Scope", review.taskSummary.scope, 5),
      this.renderBriefRow(
        "Акторы и системы",
        [...review.taskSummary.actors, ...review.taskSummary.systems],
        6,
      ),
      this.renderBriefRow("Покрытие", [review.taskSummary.coverage], 1),
    ]
      .filter((row) => row.length > 0)
      .join("");

    if (!lead && !rows) return "";

    return `<section class="brief">
  <h3>Суть задачи</h3>
  ${lead ? `<p class="lead">${this.escape(lead)}</p>` : ""}
  ${rows ? `<dl class="brief-list">${rows}</dl>` : ""}
</section>`;
  }

  private renderFindings(review: RequirementsReviewArtifact): string {
    const sections: readonly ReviewSectionDescriptor[] = [
      { key: "risks", title: "Риски", items: review.risks },
      { key: "ambiguities", title: "Неоднозначности", items: review.ambiguities },
      { key: "contradictions", title: "Противоречия", items: review.contradictions },
      { key: "gaps", title: "Пробелы", items: review.gaps },
      { key: "dependencies", title: "Зависимости", items: review.dependencies },
      {
        key: "nonTestableAreas",
        title: "Нетестируемые зоны",
        items: review.nonTestableAreas,
      },
      {
        key: "criticalChecks",
        title: "Критичные проверки",
        items: review.criticalChecks,
      },
    ];

    const findings = sections
      .flatMap((section) =>
        section.items.map((item) => ({
          sectionKey: section.key,
          sectionTitle: section.title,
          item,
        })),
      )
      .sort(
        (left, right) =>
          this.severityRank(right.item.severity) -
            this.severityRank(left.item.severity) ||
          this.sectionRank(right.sectionKey) - this.sectionRank(left.sectionKey) ||
          left.item.title.localeCompare(right.item.title, "ru"),
      );

    const rendered = findings
      .map((finding, index) => this.renderFinding(finding, index + 1))
      .join("");

    return rendered
      ? `<section class="subsection"><h3>Что требует внимания</h3><p class="section-lead">Короткий список пунктов, которые QA и команда должны разобрать до или во время тестирования. Сначала самые рискованные.</p>${rendered}</section>`
      : "";
  }

  private renderFinding(finding: FlatReviewFinding, index: number): string {
    const { item } = finding;

    return `<article class="finding finding-${this.escape(item.severity)}">
  <div class="finding-title-row">
    <span class="number">${index}</span>
    <span class="severity severity-${this.escape(item.severity)}">${this.escape(this.severityLabel(item.severity))}</span>
    <span class="type">${this.escape(finding.sectionTitle)}</span>
    <h5>${this.escape(item.title)}</h5>
  </div>
  <p>${this.escape(item.description)}</p>
  <dl>
    <div><dt>Влияние</dt><dd>${this.escape(item.impact)}</dd></div>
    <div><dt>Что сделать</dt><dd>${this.escape(item.action)}</dd></div>
  </dl>
  ${this.renderEvidence(item.sourceIds, item.evidenceRefs)}
</article>`;
  }

  private renderQuestions(questions: readonly RequirementsQuestion[]): string {
    if (questions.length === 0) return "";

    return `<section class="subsection">
  <h3>Вопросы, которые нужно прояснить</h3>
  <ol class="question-list">
    ${questions.map((question) => `<li>
      <p><strong>${this.escape(question.question)}</strong>${question.rationale ? ` — ${this.escape(question.rationale)}` : ""}</p>
      ${this.renderSourceLinks(question.sourceIds, question.evidenceRefs)}
    </li>`).join("")}
  </ol>
</section>`;
  }

  private renderBriefRow(
    title: string,
    values: readonly string[],
    maxItems: number,
  ): string {
    const normalized = values
      .map((value) => this.cleanSummaryText(value))
      .filter((value) => value.length > 0);
    if (normalized.length === 0) return "";

    const visible = normalized.slice(0, maxItems);
    return `<div>
  <dt>${this.escape(title)}</dt>
  <dd>${visible.map((value) => this.escape(value)).join("; ")}</dd>
</div>`;
  }

  private renderEvidence(
    sourceIds: readonly string[],
    evidenceRefs: readonly {
      sourceId: string;
      label: string;
      quote: string;
      href: string | null;
      deepLinkUrl: string | null;
    }[],
  ): string {
    const refs = evidenceRefs.slice(0, 2);
    const sourceLinks = this.renderSourceLinks(sourceIds, evidenceRefs);

    if (refs.length === 0 && !sourceLinks) return "";

    return `<div class="evidence evidence-compact">
  ${sourceLinks}
  ${refs.length > 0 ? `<ul>
    ${refs.map((ref) => this.renderEvidenceReference(ref)).join("")}
  </ul>` : ""}
</div>`;
  }

  private renderEvidenceReference(ref: Readonly<{
    sourceId: string;
    label: string;
    quote: string;
    href: string | null;
    deepLinkUrl: string | null;
  }>): string {
    return `<li class="evidence-fragment">
  <div class="evidence-fragment-head">
    <strong>${this.escape(ref.label)}</strong>
    ${this.renderLink("источник", ref.deepLinkUrl ?? ref.href)}
  </div>
  ${this.renderEvidenceQuote(ref.quote)}
</li>`;
  }

  private renderEvidenceQuote(quote: string): string {
    const cleanQuote = this.cleanEvidenceQuote(quote);
    if (!cleanQuote) return "";

    if (this.isMarkdownTable(cleanQuote)) {
      return this.renderMarkdownTable(cleanQuote);
    }

    return `<pre class="evidence-quote">${this.escape(cleanQuote)}</pre>`;
  }

  private renderSourceLinks(
    sourceIds: readonly string[],
    evidenceRefs: readonly {
      sourceId: string;
      href: string | null;
      deepLinkUrl: string | null;
    }[],
  ): string {
    const refsBySourceId = new Map<string, string | null>();
    for (const ref of evidenceRefs) {
      if (!refsBySourceId.has(ref.sourceId)) {
        refsBySourceId.set(ref.sourceId, ref.deepLinkUrl ?? ref.href);
      }
    }

    const linksByLabel = new Map<string, string | null>();
    for (const sourceId of sourceIds) {
      const label = this.formatSourceLabel(sourceId);
      const url = refsBySourceId.get(sourceId) ?? null;
      if (!linksByLabel.has(label) || (!linksByLabel.get(label) && url)) {
        linksByLabel.set(label, url);
      }
    }

    const links = [...linksByLabel.entries()].slice(0, 5).map(([label, url]) => {
      return url
        ? `<a href="${this.escapeAttribute(url)}">${this.escape(label)}</a>`
        : `<span>${this.escape(label)}</span>`;
    });

    return links.length > 0
      ? `<div class="source-links"><span>Источники:</span>${links.join("")}</div>`
      : "";
  }

  private formatSourceLabel(sourceId: string): string {
    const normalized = sourceId.trim();
    const trackerMatch = normalized.match(/^tracker:\s*([A-Z][A-Z0-9]+-\d+)/i);
    if (trackerMatch?.[1]) return trackerMatch[1];

    const docMatch = normalized.match(/^doc:\s*([A-Z][A-Z0-9]+-\d+)/i);
    if (docMatch?.[1]) return docMatch[1];

    const attachmentMatch = normalized.match(/([A-Z][A-Z0-9]+-\d+).*attachment/i);
    if (attachmentMatch?.[1]) return attachmentMatch[1];

    return normalized
      .replace(/^tracker:\s*/i, "")
      .replace(/^doc:\s*/i, "")
      .replace(/:attachment:[^:\s]+/gi, "")
      .replace(/attachment:[^:\s]+/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  private renderLink(label: string, url: string | null): string {
    if (!url) return "";

    return `<a href="${this.escapeAttribute(url)}">${this.escape(label)}</a>`;
  }

  private renderMaybeLink(label: string, url: string | null): string {
    return url
      ? this.renderLink(label, url)
      : this.escape(label);
  }

  private hasReview(result: AnalysisResultArtifact): boolean {
    return result.scopes.some((scope) => Boolean(scope.requirementsReview));
  }

  private countReportItems(scopes: readonly AnalysisScopeResultArtifact[]): ReportCounters {
    const reviews = scopes
      .map((scope) => scope.requirementsReview)
      .filter((review): review is RequirementsReviewArtifact => Boolean(review));
    const findings = reviews.reduce((sum, review) => sum + this.reviewFindings(review).length, 0);
    const highPriorityFindings = reviews.reduce(
      (sum, review) =>
        sum +
        this.reviewFindings(review).filter(
          (finding) =>
            finding.severity === "critical" || finding.severity === "high",
        ).length,
      0,
    );
    const questions = reviews.reduce(
      (sum, review) => sum + review.questions.length,
      0,
    );

    return { findings, highPriorityFindings, questions };
  }

  private reviewFindings(review: RequirementsReviewArtifact): readonly RequirementsFinding[] {
    return [
      ...review.risks,
      ...review.ambiguities,
      ...review.contradictions,
      ...review.gaps,
      ...review.dependencies,
      ...review.nonTestableAreas,
      ...review.criticalChecks,
    ];
  }

  private resolveTestExportUrl(result: AnalysisResultArtifact): string | null {
    for (const receipt of [result.tmsPublication, ...result.scopes.map(scope => scope.tmsPublication)]) {
      if (receipt?.status !== "created") continue;
      if (receipt.testCasesPath?.startsWith("/api/workspace/exports/")) return receipt.testCasesPath;
      if (receipt.planPublication?.testPlanUrl) return receipt.planPublication.testPlanUrl;
    }
    return null;
  }

  private resolveWikiUrl(result: AnalysisResultArtifact): string | null {
    if (result.documentation?.wikiPublication.url) {
      return result.documentation.wikiPublication.url;
    }

    for (const scope of result.scopes) {
      const url = scope.documentation?.wikiPublication.url;
      if (url) return url;
    }

    return null;
  }

  private severityLabel(severity: RequirementsFinding["severity"]): string {
    switch (severity) {
      case "critical":
        return "Критично";
      case "high":
        return "Высокий";
      case "medium":
        return "Средний";
      case "low":
        return "Низкий";
    }
  }

  private severityRank(severity: RequirementsFinding["severity"]): number {
    switch (severity) {
      case "critical":
        return 4;
      case "high":
        return 3;
      case "medium":
        return 2;
      case "low":
        return 1;
    }
  }

  private sectionRank(section: RequirementsReviewFindingSection): number {
    switch (section) {
      case "criticalChecks":
        return 7;
      case "risks":
        return 6;
      case "gaps":
        return 5;
      case "contradictions":
        return 4;
      case "ambiguities":
        return 3;
      case "dependencies":
        return 2;
      case "nonTestableAreas":
        return 1;
    }
  }

  private formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat("ru-RU", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Moscow",
    }).format(date);
  }

  private firstNonEmpty(...values: readonly (string | null | undefined)[]): string {
    return values.find((value) => value && value.trim().length > 0)?.trim() ?? "";
  }

  private cleanSummaryText(value: string | null | undefined): string {
    const normalized = String(value ?? "").replace(/\s+/g, " ").trim();
    if (!normalized) return "";
    if (this.isPipelineText(normalized)) return "";
    if (this.issueKeyMatches(normalized) > 0) return "";
    if (normalized.length > 420) return "";

    return normalized;
  }

  private cleanEvidenceQuote(value: string | null | undefined): string {
    const normalized = String(value ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    const compact = normalized.replace(/\s+/g, " ");
    if (!compact || normalized.includes("�")) return "";
    if (
      (normalized.match(/;/g)?.length ?? 0) > 14 ||
      (normalized.length > 720 && /\d+\s+\S+/.test(compact))
    ) {
      return "";
    }

    return normalized.length > 620 ? `${normalized.slice(0, 617).trim()}...` : normalized;
  }

  private isMarkdownTable(value: string): boolean {
    const lines = value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const headerLine = lines[0];
    const separatorLine = lines[1];
    if (!headerLine || !separatorLine) return false;

    return (
      headerLine.includes("|") &&
      /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(separatorLine)
    );
  }

  private renderMarkdownTable(value: string): string {
    const lines = value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const headerLine = lines[0];
    if (!headerLine) {
      return `<pre class="evidence-quote">${this.escape(value)}</pre>`;
    }

    const headerCells = this.parseMarkdownTableRow(headerLine);
    const rows = lines.slice(2, 8).map((line) => this.parseMarkdownTableRow(line));

    if (headerCells.length === 0 || rows.length === 0) {
      return `<pre class="evidence-quote">${this.escape(value)}</pre>`;
    }

    return `<table class="evidence-table">
  <thead><tr>${headerCells.map((cell) => `<th>${this.escape(cell)}</th>`).join("")}</tr></thead>
  <tbody>
    ${rows.map((row) => `<tr>${row.map((cell) => `<td>${this.escape(cell)}</td>`).join("")}</tr>`).join("")}
  </tbody>
</table>`;
  }

  private parseMarkdownTableRow(value: string): readonly string[] {
    return value
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim())
      .filter((cell) => cell.length > 0);
  }

  private isPipelineText(value: string): boolean {
    const normalized = value.toLowerCase();
    return [
      "chunk",
      "evidence",
      "review items",
      "requirements review",
      "schema",
      "contract",
      "source context",
      "source index",
      "artifact",
      "артефакт",
      "чанк",
      "сегмент",
      "доказанн",
      "вернуть только",
      "модель",
      "sova выполнила",
      "sova",
    ].some((marker) => normalized.includes(marker));
  }

  private issueKeyMatches(value: string): number {
    return value.match(/[A-Z][A-Z0-9]+-\d+/g)?.length ?? 0;
  }

  private escape(value: string | number | boolean | null | undefined): string {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  private escapeAttribute(value: string): string {
    return this.escape(value).replace(/"/g, "&quot;");
  }

  private styles(): string {
    return `
      * { box-sizing: border-box; }
      body {
        margin: 0;
        color: #1f2329;
        background: #fff;
        font: 14px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      a { color: #0b63f6; text-decoration: none; }
      h1, h2, h3, h4, h5, p { margin: 0; }
      h1 { font-size: 30px; line-height: 1.12; letter-spacing: 0; }
      h2 { font-size: 23px; line-height: 1.2; letter-spacing: 0; }
      h3 { font-size: 18px; margin-bottom: 10px; letter-spacing: 0; }
      h4 { font-size: 14px; margin-bottom: 8px; letter-spacing: 0; }
      h5 { font-size: 14px; line-height: 1.35; letter-spacing: 0; }
      ul { margin: 0; padding-left: 18px; }
      li + li { margin-top: 6px; }
      .report-header {
        display: grid;
        gap: 14px;
        padding: 8px 0 22px;
        border-bottom: 2px solid #1f2329;
      }
      .report-title {
        display: grid;
        gap: 6px;
      }
      .report-title p {
        color: #667085;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
      }
      .report-source {
        display: grid;
        gap: 4px;
        max-width: 92%;
      }
      .report-source span {
        color: #667085;
        font-size: 11px;
        font-weight: 700;
      }
      .report-source strong {
        color: #1f2329;
        font-size: 16px;
        line-height: 1.35;
      }
      .report-meta,
      .report-links {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
        align-items: center;
      }
      .report-meta span {
        border-right: 1px solid #d0d5dd;
        padding-right: 7px;
        color: #667085;
        font-size: 12px;
      }
      .report-meta span:last-child {
        border-right: 0;
        padding-right: 0;
      }
      .report-links a {
        font-size: 12px;
      }
      .eyebrow {
        margin-bottom: 6px;
        color: #6b7280;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
      }
      .muted { margin-top: 8px; color: #6b7280; }
      .section {
        padding: 20px 0;
        border-bottom: 1px solid #eef0f3;
      }
      .scope { page-break-before: auto; }
      .scope-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 18px;
        margin-bottom: 18px;
      }
      .brief, .subsection {
        margin-top: 18px;
        page-break-inside: avoid;
      }
      .info-card {
        border: 1px solid #e5e7eb;
        border-radius: 10px;
        padding: 12px;
        background: #fff;
      }
      .label {
        display: block;
        margin-bottom: 3px;
        color: #6b7280;
        font-size: 11px;
      }
      .source-table {
        display: grid;
        gap: 0;
        margin-top: 8px;
        border-top: 1px solid #e5e7eb;
      }
      .source-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 18px;
        align-items: center;
        padding: 12px 0;
        border-bottom: 1px solid #eef0f3;
      }
      .source-row div {
        display: grid;
        gap: 2px;
        min-width: 0;
      }
      .source-row strong {
        color: #1f2329;
        font-size: 13px;
      }
      .source-row span {
        color: #475467;
      }
      .links {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 12px;
      }
      .lead {
        max-width: 92%;
        margin-bottom: 12px;
        color: #344054;
        font-size: 15px;
      }
      .section-lead {
        margin: -4px 0 12px;
        color: #374151;
      }
      .brief-list {
        display: grid;
        grid-template-columns: 1fr;
        gap: 0;
        margin: 0;
        border-top: 1px solid #e5e7eb;
      }
      .brief-list div {
        display: grid;
        grid-template-columns: 140px 1fr;
        gap: 16px;
        padding: 9px 0;
        border-bottom: 1px solid #eef0f3;
      }
      .brief-list dt {
        color: #667085;
        font-size: 12px;
        font-weight: 700;
      }
      .brief-list dd {
        margin: 0;
        color: #344054;
      }
      .finding {
        position: relative;
        padding: 12px 0 12px 16px;
        border-top: 1px solid #e5e7eb;
        page-break-inside: avoid;
      }
      .finding::before {
        content: "";
        position: absolute;
        left: 0;
        top: 14px;
        bottom: 14px;
        width: 3px;
        border-radius: 999px;
        background: #98a2b3;
      }
      .finding-critical::before { background: #d92d20; }
      .finding-high::before { background: #f79009; }
      .finding-medium::before { background: #6172f3; }
      .finding-low::before { background: #667085; }
      .finding + .finding { margin-top: 0; }
      .finding-title-row {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin-bottom: 8px;
      }
      .number {
        color: #98a2b3;
        font-size: 12px;
        font-weight: 700;
      }
      .finding p { color: #374151; }
      .question-list {
        display: block;
        margin: 0;
        padding: 0;
        list-style: none;
        counter-reset: questions;
      }
      .question-list li {
        position: relative;
        padding: 10px 0 10px 42px;
        border-top: 1px solid #e5e7eb;
        page-break-inside: avoid;
      }
      .question-list li:last-child {
        border-bottom: 1px solid #e5e7eb;
      }
      .question-list li::before {
        counter-increment: questions;
        content: "Q" counter(questions);
        position: absolute;
        left: 0;
        top: 11px;
        color: #306ce3;
        font-size: 11px;
        font-weight: 700;
      }
      .question-list p {
        color: #344054;
      }
      .question-list strong {
        color: #1f2329;
      }
      .severity {
        flex: 0 0 auto;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 10px;
        font-weight: 700;
        color: #fff;
      }
      .severity-critical { background: #d92d20; }
      .severity-high { background: #f79009; }
      .severity-medium { background: #6172f3; }
      .severity-low { background: #667085; }
      .type {
        flex: 0 0 auto;
        border-radius: 999px;
        background: #f2f4f7;
        padding: 2px 8px;
        color: #475467;
        font-size: 10px;
        font-weight: 700;
      }
      dl {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin: 10px 0 0;
      }
      dt {
        color: #6b7280;
        font-size: 11px;
        font-weight: 700;
      }
      dd { margin: 2px 0 0; color: #374151; }
      .evidence {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid #eef0f3;
      }
      .evidence-compact {
        display: grid;
        gap: 7px;
      }
      .evidence-compact ul {
        display: grid;
        gap: 7px;
        padding: 0;
        list-style: none;
      }
      .evidence-compact li {
        margin: 0;
        color: #667085;
        font-size: 11px;
      }
      .evidence-fragment {
        padding: 8px 10px;
        border-radius: 8px;
        background: #f8fafc;
        page-break-inside: avoid;
      }
      .evidence-fragment-head {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: baseline;
        margin-bottom: 5px;
      }
      .evidence-fragment-head strong {
        color: #475467;
        font-weight: 600;
      }
      .evidence-fragment-head a {
        font-size: 10px;
      }
      .source-links {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: baseline;
        color: #667085;
        font-size: 11px;
      }
      .source-links > span:first-child {
        color: #98a2b3;
        font-weight: 600;
      }
      .source-links a,
      .source-links span:not(:first-child) {
        color: #306ce3;
      }
      .evidence-quote {
        margin: 0;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        color: #344054;
        font: 11px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      .evidence-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        color: #344054;
        font-size: 10px;
      }
      .evidence-table th,
      .evidence-table td {
        border: 1px solid #e5e7eb;
        padding: 4px 5px;
        text-align: left;
        vertical-align: top;
        overflow-wrap: anywhere;
      }
      .evidence-table th {
        background: #eef2f7;
        color: #475467;
        font-weight: 700;
      }
      .badges {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 8px;
      }
      .badges span {
        border-radius: 999px;
        background: #f2f4f7;
        padding: 2px 7px;
        color: #475467;
        font-size: 10px;
      }
      blockquote {
        margin: 5px 0 0;
        padding-left: 9px;
        border-left: 2px solid #d0d5dd;
        color: #667085;
      }
      .page-break-avoid { page-break-inside: avoid; }
    `;
  }
}
