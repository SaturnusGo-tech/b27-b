import { Injectable } from "@nestjs/common";

import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import type { DocumentationHttpResponse } from "../../types/documentation/documentation.types";

const AUTH_INTERSTITIAL_SAMPLE_BYTES = 48_000;

@Injectable()
export class DocumentationAuthInterstitialGuardService {
  assertHttpResponse(
    response: DocumentationHttpResponse,
    finalUrl: URL,
  ): void {
    if (!this.isAuthInterstitial(response.body, response.contentType, finalUrl)) {
      return;
    }

    throw this.authRequired(finalUrl);
  }

  assertExtractedText(text: string, finalUrl: URL): void {
    if (!this.isAuthText(text, finalUrl)) {
      return;
    }

    throw this.authRequired(finalUrl);
  }

  isAuthInterstitial(
    body: Buffer,
    contentType: string | null,
    finalUrl: URL,
  ): boolean {
    const sample = this.sampleText(body, contentType);
    return Boolean(sample && this.isAuthText(sample, finalUrl));
  }

  private isAuthText(text: string, finalUrl: URL): boolean {
    const normalized = text
      .replace(/\s+/g, " ")
      .trim()
      .toLocaleLowerCase("ru-RU");

    if (!normalized) {
      return false;
    }

    const loginForm = /<form\b/.test(normalized) && /type=["']password["']|name=["'](?:password|passwd)["']/.test(normalized);
    const authTitle = /<title>\s*(?:sign in|log in|login|authorization|авторизация|вход)/.test(normalized);
    return loginForm && (authTitle || /\/(?:login|signin|auth)(?:\/|$)/.test(finalUrl.pathname));
  }

  private sampleText(
    body: Buffer,
    contentType: string | null,
  ): string | null {
    if (body.length === 0) {
      return null;
    }

    const mime = contentType?.split(";")[0]?.trim().toLocaleLowerCase("ru-RU");
    const looksTextual =
      !mime ||
      mime.startsWith("text/") ||
      mime.includes("html") ||
      mime.includes("xml") ||
      mime.includes("json") ||
      this.startsWithHtml(body);

    if (!looksTextual) {
      return null;
    }

    return body
      .subarray(0, Math.min(body.length, AUTH_INTERSTITIAL_SAMPLE_BYTES))
      .toString("utf8");
  }

  private startsWithHtml(body: Buffer): boolean {
    const prefix = body
      .subarray(0, Math.min(body.length, 512))
      .toString("utf8")
      .trimStart()
      .toLocaleLowerCase("ru-RU");

    return (
      prefix.startsWith("<!doctype html") ||
      prefix.startsWith("<html") ||
      prefix.includes("<title>авторизация")
    );
  }

  private authRequired(finalUrl: URL): ExternalSourceError {
    return new ExternalSourceError(
      "DOCUMENT_AUTH_REQUIRED",
      "Documentation source requires authentication and was skipped",
      {
        host: finalUrl.hostname,
      },
    );
  }
}
