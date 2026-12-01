import { Body, Controller, Get, Header, Headers, Post, Query, Res, StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { createHash } from "node:crypto";

import { RequestUserIdService } from "../../../../../shared/identity/services/request-user-id/request-user-id.service";
import type { RequestHeaderCollection } from "../../../../../shared/identity/types/request-user/request-user.types";
import { AppError } from "../../../../../shared/errors/exceptions/app-error/app-error";
import type { DocumentationSource, DocumentationSourcesInspectionResponse } from "../../types/documentation/documentation.types";
import { InspectDocumentationSourcesDto } from "../../dto/inspect-documentation-sources/inspect-documentation-sources.dto";
import { DocumentationSourcePreviewQueryDto, DocumentationSourceReaderQueryDto } from "../../dto/documentation-source-reader/documentation-source-reader.dto";
import { DocumentationFetchService } from "../../services/documentation-fetch/documentation-fetch.service";
import { DocumentationSourceInspectionService } from "../../services/documentation-source-inspection/documentation-source-inspection.service";
import { DocumentationPreviewService, type DocumentationPreview } from "../../services/documentation-preview/documentation-preview.service";

@Controller("api/analysis/documentation-sources")
export class DocumentationSourcesController {
  public constructor(
    private readonly inspection: DocumentationSourceInspectionService,
    private readonly preview: DocumentationPreviewService,
    private readonly fetch: DocumentationFetchService,
    private readonly users: RequestUserIdService,
  ) {}

  @Post("inspect")
  async inspect(
    @Body() body: InspectDocumentationSourcesDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<DocumentationSourcesInspectionResponse> {
    await this.users.resolve(headers);
    return this.inspection.inspectAll(body.documentationUrls);
  }

  @Get("reader")
  @Header("Cache-Control", "no-store")
  @Header("Content-Security-Policy", "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: blob: https:; frame-src 'self'")
  @Header("Content-Type", "text/html; charset=utf-8")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("X-Frame-Options", "SAMEORIGIN")
  async readerSource(
    @Query() query: DocumentationSourceReaderQueryDto,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<string> {
    await this.users.resolve(headers);
    const fileName = this.safeFileName(query.name) ?? this.safeFileNameFromUrl(query.url) ?? "Документ";
    const browserPreviewBadge = this.browserPreviewBadge(query.url, fileName);

    if (!browserPreviewBadge) {
      let documentation: DocumentationSource;

      try {
        documentation = await this.fetch.fetchDocumentation(
          query.url,
          this.readerSourceId(query.url),
        );
      } catch (error) {
        if (this.isDocumentationAuthRequired(error)) {
          return this.unavailableReaderHtml(fileName);
        }

        throw error;
      }

      return this.textReaderHtml(fileName, documentation);
    }

    const previewUrl = new URL(
      "/api/analysis/documentation-sources/preview",
      "http://sova.local",
    );
    previewUrl.searchParams.set("url", query.url);
    previewUrl.searchParams.set("name", fileName);

    return this.readerHtml(
      fileName,
      `${previewUrl.pathname}${previewUrl.search}`,
      browserPreviewBadge,
    );
  }

  @Get("preview")
  @Header("Cache-Control", "no-store")
  @Header("Content-Security-Policy", "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self' data: blob: https:; frame-src 'self'")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("X-Frame-Options", "SAMEORIGIN")
  async previewSource(
    @Query() query: DocumentationSourcePreviewQueryDto,
    @Res({ passthrough: true }) response: Response,
    @Headers() headers: RequestHeaderCollection,
  ): Promise<StreamableFile> {
    await this.users.resolve(headers);
    let preview: DocumentationPreview;

    try {
      preview = await this.preview.fetchPreview(query.url);
    } catch (error) {
      if (this.isDocumentationAuthRequired(error)) {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.setHeader("Content-Disposition", "inline");
        return new StreamableFile(
          Buffer.from(this.unavailableReaderHtml(query.name ?? "Документ")),
        );
      }

      throw error;
    }
    const fileName = this.safeFileName(query.name) ?? this.safeFileNameFromUrl(preview.finalUrl);

    response.setHeader("Content-Type", preview.contentType);
    response.setHeader(
      "Content-Disposition",
      `inline${fileName ? `; filename="${fileName}"` : ""}`,
    );

    return new StreamableFile(preview.body);
  }

  private safeFileName(value: string | undefined): string | null {
    const cleaned = value?.replace(/[^\p{L}\p{N}._ -]+/gu, "_").trim();
    return cleaned ? cleaned.slice(0, 160) : null;
  }

  private safeFileNameFromUrl(value: string): string | null {
    try {
      const pathname = new URL(value).pathname;
      const name = decodeURIComponent(pathname.split("/").filter(Boolean).at(-1) ?? "");
      return this.safeFileName(name);
    } catch {
      return null;
    }
  }

  private browserPreviewBadge(url: string, fileName: string): string | null {
    const extension = this.fileExtension(fileName) ?? this.fileExtension(url);

    if (extension === "pdf") return "PDF";
    if (["gif", "jpeg", "jpg", "png", "webp"].includes(extension ?? "")) return "IMG";

    return null;
  }

  private fileExtension(value: string): string | null {
    try {
      const pathname = new URL(value).pathname;
      return this.fileExtensionFromPath(pathname);
    } catch {
      return this.fileExtensionFromPath(value);
    }
  }

  private fileExtensionFromPath(value: string): string | null {
    const match = value.toLowerCase().match(/\.([a-z0-9]+)(?:[?#].*)?$/);
    return match?.[1] ?? null;
  }

  private isDocumentationAuthRequired(error: unknown): boolean {
    return error instanceof AppError && error.code === "DOCUMENT_AUTH_REQUIRED";
  }

  private readerSourceId(url: string): string {
    const digest = createHash("sha256").update(url).digest("hex").slice(0, 20);
    return `doc-reader:${digest}`;
  }

  private readerHtml(title: string, previewPath: string, badge: string): string {
    const safeTitle = this.escapeHtml(title);
    const safePreviewPath = this.escapeHtml(previewPath);
    const safeBadge = this.escapeHtml(badge);

    return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    :root {
      color-scheme: light;
      --reader-bg: #f5f7fb;
      --reader-surface: #ffffff;
      --reader-border: #d9dee8;
      --reader-text: #1d222b;
      --reader-muted: #6b7280;
      --reader-accent: #2f6fed;
    }

    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; }
    body {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--reader-bg);
      color: var(--reader-text);
      font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    .reader-header {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 56px;
      padding: 10px 18px;
      border-bottom: 1px solid var(--reader-border);
      background: rgba(255, 255, 255, 0.96);
      box-shadow: 0 6px 18px rgba(28, 36, 56, 0.08);
      z-index: 1;
    }

    .reader-icon {
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: color-mix(in srgb, var(--reader-accent) 12%, white);
      color: var(--reader-accent);
      font-weight: 750;
      letter-spacing: 0;
    }

    .reader-title {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .reader-title strong {
      max-width: 72vw;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 15px;
      font-weight: 650;
    }

    .reader-title span {
      color: var(--reader-muted);
      font-size: 12px;
    }

    .reader-frame {
      flex: 1;
      min-height: 0;
      padding: 14px;
    }

    iframe {
      width: 100%;
      height: 100%;
      border: 1px solid var(--reader-border);
      border-radius: 12px;
      background: var(--reader-surface);
      box-shadow: 0 16px 34px rgba(28, 36, 56, 0.10);
    }
  </style>
</head>
<body>
  <header class="reader-header">
    <div class="reader-icon">${safeBadge}</div>
    <div class="reader-title">
      <strong>${safeTitle}</strong>
      <span>Предпросмотр</span>
    </div>
  </header>
  <main class="reader-frame">
    <iframe src="${safePreviewPath}" title="${safeTitle}"></iframe>
  </main>
</body>
</html>`;
  }

  private unavailableReaderHtml(title: string): string {
    const safeTitle = this.escapeHtml(title);

    return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    :root {
      color-scheme: light;
      --reader-bg: #f5f7fb;
      --reader-surface: #ffffff;
      --reader-text: #1d222b;
      --reader-muted: #6b7280;
    }

    * { box-sizing: border-box; }
    html, body { width: 100%; height: 100%; margin: 0; }
    body {
      display: grid;
      place-items: center;
      padding: 24px;
      background: var(--reader-bg);
      color: var(--reader-text);
      font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    .reader-empty {
      width: min(460px, 100%);
      padding: 24px;
      text-align: center;
    }

    h1 {
      margin: 0 0 8px;
      font-size: 18px;
      line-height: 1.25;
      font-weight: 650;
    }

    p {
      margin: 0;
      color: var(--reader-muted);
      font-size: 13px;
    }
  </style>
</head>
<body>
  <main class="reader-empty">
    <h1>Документ не открылся</h1>
    <p>${safeTitle}</p>
  </main>
</body>
</html>`;
  }

  private textReaderHtml(title: string, documentation: DocumentationSource): string {
    const safeTitle = this.escapeHtml(title);
    const safeUrl = this.escapeHtml(documentation.finalUrl);
    const safeReader = this.escapeHtml(documentation.readerToolName);
    const safeText = this.escapeHtml(documentation.text);
    const badge = this.textReaderBadge(documentation.contentFamily);
    const truncated = documentation.truncated
      ? "<span class=\"reader-chip\">показан фрагмент</span>"
      : "";

    return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    :root {
      color-scheme: light;
      --reader-bg: #f5f7fb;
      --reader-surface: #ffffff;
      --reader-border: #d9dee8;
      --reader-text: #1d222b;
      --reader-muted: #6b7280;
      --reader-accent: #2f6fed;
    }

    * { box-sizing: border-box; }
    html, body { width: 100%; min-height: 100%; margin: 0; }
    body {
      background: var(--reader-bg);
      color: var(--reader-text);
      font: 14px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    .reader-header {
      position: sticky;
      top: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 58px;
      padding: 10px 18px;
      border-bottom: 1px solid var(--reader-border);
      background: rgba(255, 255, 255, 0.96);
      box-shadow: 0 6px 18px rgba(28, 36, 56, 0.08);
      z-index: 1;
    }

    .reader-icon {
      display: grid;
      place-items: center;
      width: 38px;
      height: 34px;
      border-radius: 10px;
      background: color-mix(in srgb, var(--reader-accent) 12%, white);
      color: var(--reader-accent);
      font-weight: 750;
      letter-spacing: 0;
    }

    .reader-title {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .reader-title strong {
      max-width: 72vw;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 15px;
      font-weight: 650;
    }

    .reader-title span {
      color: var(--reader-muted);
      font-size: 12px;
    }

    .reader-chip {
      display: inline-flex;
      width: fit-content;
      margin-top: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      background: #eef3ff;
      color: #3158b4;
      font-size: 11px;
      font-weight: 650;
    }

    main {
      padding: 18px;
    }

    .reader-card {
      max-width: 1080px;
      margin: 0 auto;
      padding: 24px;
      border: 1px solid var(--reader-border);
      border-radius: 14px;
      background: var(--reader-surface);
      box-shadow: 0 16px 34px rgba(28, 36, 56, 0.10);
    }

    pre {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font: 13px/1.55 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
    }
  </style>
</head>
<body>
  <header class="reader-header">
    <div class="reader-icon">${this.escapeHtml(badge)}</div>
    <div class="reader-title">
      <strong>${safeTitle}</strong>
      <span>${safeReader} · ${safeUrl}</span>
      ${truncated}
    </div>
  </header>
  <main>
    <article class="reader-card">
      <pre>${safeText}</pre>
    </article>
  </main>
</body>
</html>`;
  }

  private textReaderBadge(value: DocumentationSource["contentFamily"]): string {
    if (value === "spreadsheet") return "XLS";
    if (value === "word") return "DOC";
    if (value === "markdown") return "MD";
    if (value === "html") return "HTML";
    if (value === "pdf") return "PDF";
    return "TXT";
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }
}
