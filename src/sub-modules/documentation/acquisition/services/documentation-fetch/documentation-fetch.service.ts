// src/sub-modules/documentation/acquisition/services/documentation-fetch/documentation-fetch.service.ts

import { Injectable } from "@nestjs/common";

import { ALLOWED_DOCUMENTATION_CONTENT_TYPES } from "../../constants/documentation-content-types/documentation-content-types.constants";
import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppError } from "../../../../../shared/errors/exceptions/app-error/app-error";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { TransientDependencyError } from "../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import type {
  DocumentationHttpResponse,
  DocumentationSource,
  SafeDocumentationTarget,
} from "../../types/documentation/documentation.types";
import { DocumentationHttpClientService } from "../documentation-http-client/documentation-http-client.service";
import { DocumentationReaderRegistryService } from "../documentation-reader-registry/documentation-reader-registry.service";
import { DocumentationUrlPolicyService } from "../documentation-url-policy/documentation-url-policy.service";
import { DocumentationAuthInterstitialGuardService } from "../documentation-auth-interstitial-guard/documentation-auth-interstitial-guard.service";

@Injectable()
export class DocumentationFetchService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly policy: DocumentationUrlPolicyService,
    private readonly httpClient: DocumentationHttpClientService,
    private readonly readers: DocumentationReaderRegistryService,
    private readonly authInterstitials: DocumentationAuthInterstitialGuardService,
  ) {}

  async fetchDocumentation(
    rawUrl: string,
    sourceId: string,
  ): Promise<DocumentationSource> {
    let target = await this.policy.assertSafe(rawUrl, {
      allowHttp: this.config.documentLimits.allowHttpUrls,
    });

    for (
      let redirectCount = 0;
      redirectCount <= this.config.documentLimits.maxRedirects;
      redirectCount += 1
    ) {
      const response = await this.getWithRetry(target);

      if (this.isRedirect(response.statusCode) && response.location) {
        if (redirectCount >= this.config.documentLimits.maxRedirects) {
          throw new ExternalSourceError(
            "DOCUMENT_REDIRECT_LIMIT",
            "Documentation redirect limit was exceeded",
          );
        }

        const redirectedUrl = new URL(
          response.location,
          target.url,
        ).toString();

        target = await this.policy.assertSafe(redirectedUrl, {
          allowHttp: this.config.documentLimits.allowHttpUrls,
        });
        continue;
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw new ExternalSourceError(
          "DOCUMENT_FETCH_FAILED",
          "Documentation source could not be read",
          { status: response.statusCode },
        );
      }

      this.authInterstitials.assertHttpResponse(response, target.url);
      const contentType = this.validateContentType(response.contentType, target.url);
      const extracted = await this.readers.read({
        sourceId,
        finalUrl: target.url.toString(),
        contentType,
        body: response.body,
      });
      this.authInterstitials.assertExtractedText(extracted.text, target.url);
      const truncated =
        extracted.text.length > this.config.documentLimits.maxTextChars;

      const text = truncated
        ? extracted.text.slice(0, this.config.documentLimits.maxTextChars)
        : extracted.text;

      if (!text) {
        throw new ExternalSourceError(
          "DOCUMENT_TEXT_EMPTY",
          "Documentation source did not contain usable text",
        );
      }

      return {
        sourceId,
        requestedUrl: rawUrl,
        finalUrl: target.url.toString(),
        contentType,
        contentFamily: extracted.contentFamily,
        readerToolName: extracted.readerToolName,
        text,
        truncated,
        fetchedAt: new Date().toISOString(),
      };
    }

    throw new ExternalSourceError(
      "DOCUMENT_REDIRECT_LIMIT",
      "Documentation redirect limit was exceeded",
    );
  }

  private async getWithRetry(
    target: SafeDocumentationTarget,
  ): Promise<DocumentationHttpResponse> {
    const maxAttempts = this.config.documentLimits.fetchMaxAttempts;
    let lastError: unknown = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await this.httpClient.get(target);

        if (this.isRetryableStatus(response.statusCode)) {
          throw new TransientDependencyError(
            "DOCUMENT_FETCH_FAILED",
            "Documentation source could not be read",
            { status: response.statusCode },
          );
        }

        return response;
      } catch (error) {
        lastError = error;

        if (!this.shouldRetry(error) || attempt >= maxAttempts) {
          throw error;
        }

        await this.delay(this.retryDelayMs(attempt));
      }
    }

    throw (
      lastError ??
      new TransientDependencyError(
        "DOCUMENT_FETCH_FAILED",
        "Documentation source could not be read",
      )
    );
  }

  private shouldRetry(error: unknown): boolean {
    if (!(error instanceof AppError)) {
      return false;
    }

    if (error.retryable) {
      return true;
    }

    const status = Number(error.metadata?.status);

    return Number.isInteger(status) && this.isRetryableStatus(status);
  }

  private retryDelayMs(attempt: number): number {
    return Math.min(
      this.config.documentLimits.fetchRetryBaseDelayMs *
        2 ** Math.max(attempt - 1, 0),
      5_000,
    );
  }

  private async delay(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  private validateContentType(raw: string | null, url: URL): string {
    const contentType = String(raw ?? "").trim();
    const mime = contentType.toLowerCase().split(";")[0]?.trim() ?? "";
    const effectiveMime = mime || this.mimeFromExtension(url);

    if (!ALLOWED_DOCUMENTATION_CONTENT_TYPES.has(effectiveMime)) {
      throw new DomainValidationError(
        "DOCUMENT_CONTENT_TYPE_UNSUPPORTED",
        "Documentation source content type is not supported",
      );
    }

    return contentType || effectiveMime;
  }

  private mimeFromExtension(url: URL): string {
    const pathname = url.pathname.toLowerCase();
    if (pathname.endsWith(".pdf")) return "application/pdf";
    if (pathname.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (pathname.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (pathname.endsWith(".xls")) return "application/vnd.ms-excel";
    if (pathname.endsWith(".csv")) return "text/csv";
    if (pathname.endsWith(".md")) return "text/markdown";
    if (pathname.endsWith(".txt")) return "text/plain";
    return "application/octet-stream";
  }

  private isRedirect(status: number): boolean {
    return (
      status === 301 ||
      status === 302 ||
      status === 303 ||
      status === 307 ||
      status === 308
    );
  }

  private isRetryableStatus(status: number): boolean {
    return (
      status === 408 ||
      status === 425 ||
      status === 429 ||
      status >= 500
    );
  }
}
