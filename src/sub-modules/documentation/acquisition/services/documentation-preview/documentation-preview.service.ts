import { Injectable } from "@nestjs/common";
import { extname } from "node:path";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import type {
  DocumentationHttpResponse,
  SafeDocumentationTarget,
} from "../../types/documentation/documentation.types";
import { DocumentationAuthInterstitialGuardService } from "../documentation-auth-interstitial-guard/documentation-auth-interstitial-guard.service";
import { DocumentationHttpClientService } from "../documentation-http-client/documentation-http-client.service";
import { DocumentationUrlPolicyService } from "../documentation-url-policy/documentation-url-policy.service";

export type DocumentationPreview = Readonly<{
  body: Buffer;
  contentType: string;
  finalUrl: string;
}>;

const PREVIEW_CONTENT_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

@Injectable()
export class DocumentationPreviewService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly policy: DocumentationUrlPolicyService,
    private readonly httpClient: DocumentationHttpClientService,
    private readonly authInterstitials: DocumentationAuthInterstitialGuardService,
  ) {}

  async fetchPreview(rawUrl: string): Promise<DocumentationPreview> {
    let target = await this.policy.assertSafe(rawUrl, {
      allowHttp: this.config.documentLimits.allowHttpUrls,
    });

    for (
      let redirectCount = 0;
      redirectCount <= this.config.documentLimits.maxRedirects;
      redirectCount += 1
    ) {
      const response = await this.httpClient.get(target);

      if (this.isRedirect(response.statusCode) && response.location) {
        if (redirectCount >= this.config.documentLimits.maxRedirects) {
          throw new ExternalSourceError(
            "DOCUMENT_REDIRECT_LIMIT",
            "Documentation preview redirect limit was exceeded",
          );
        }

        target = await this.policy.assertSafe(
          new URL(response.location, target.url).toString(),
          { allowHttp: this.config.documentLimits.allowHttpUrls },
        );
        continue;
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw new ExternalSourceError(
          "DOCUMENT_PREVIEW_FETCH_FAILED",
          "Documentation preview source could not be read",
          { status: response.statusCode },
        );
      }

      this.authInterstitials.assertHttpResponse(response, target.url);
      return {
        body: response.body,
        contentType: this.previewContentType(response, target.url),
        finalUrl: target.url.toString(),
      };
    }

    throw new ExternalSourceError(
      "DOCUMENT_REDIRECT_LIMIT",
      "Documentation preview redirect limit was exceeded",
    );
  }

  private previewContentType(
    response: DocumentationHttpResponse,
    url: URL,
  ): string {
    const header = response.contentType?.split(";")[0]?.trim().toLowerCase();
    const effective = header || this.mimeFromExtension(url);

    if (!PREVIEW_CONTENT_TYPES.has(effective)) {
      throw new DomainValidationError(
        "DOCUMENT_PREVIEW_CONTENT_TYPE_UNSUPPORTED",
        "Documentation preview content type is not supported",
        { contentType: response.contentType, finalUrl: url.toString() },
      );
    }

    return effective;
  }

  private mimeFromExtension(url: URL): string {
    const extension = extname(url.pathname).toLowerCase();
    if (extension === ".pdf") return "application/pdf";
    if (extension === ".png") return "image/png";
    if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
    if (extension === ".webp") return "image/webp";
    if (extension === ".gif") return "image/gif";
    return "application/octet-stream";
  }

  private isRedirect(status: number): boolean {
    return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
  }
}
