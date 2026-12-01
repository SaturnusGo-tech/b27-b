import { Injectable } from "@nestjs/common";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type { DocumentationSourceKind } from "../../types/documentation/documentation.types";


@Injectable()
export class DocumentationSourceClassifierService {
  classify(rawUrl: string): DocumentationSourceKind {
    this.parseUrl(rawUrl);
    return "generic";
  }

  private parseUrl(rawUrl: string): URL {
    let url: URL;

    try {
      url = new URL(rawUrl);
    } catch {
      throw new DomainValidationError(
        "DOCUMENT_URL_INVALID",
        "Documentation URL is invalid",
      );
    }

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new DomainValidationError(
        "DOCUMENT_URL_SCHEME_INVALID",
        "Documentation URL must use HTTP or HTTPS",
      );
    }

    if (!url.hostname) {
      throw new DomainValidationError(
        "DOCUMENT_URL_HOST_INVALID",
        "Documentation URL host is invalid",
      );
    }

    return url;
  }
}
