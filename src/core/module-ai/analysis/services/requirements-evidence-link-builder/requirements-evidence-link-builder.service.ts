import { Injectable } from "@nestjs/common";

import {
  REQUIREMENTS_EVIDENCE_LINK_PROTOCOLS,
  REQUIREMENTS_EVIDENCE_TEXT_FRAGMENT_MAX_LENGTH,
} from "../../constants/requirements-evidence/requirements-evidence.constants";

@Injectable()
export class RequirementsEvidenceLinkBuilderService {
  createTextFragmentUrl(
    href: string | null,
    quote: string,
  ): string | null {
    if (!href) {
      return null;
    }

    const url = this.parseSupportedUrl(href);
    if (!url) {
      return null;
    }

    const text = this.buildTextFragmentValue(quote);
    if (!text) {
      return url.toString();
    }

    const existingFragment = url.hash.replace(/^#/, "");
    const fragmentPrefix = existingFragment.includes(":~:text=")
      ? existingFragment.split(":~:text=")[0] ?? ""
      : existingFragment;

    url.hash = fragmentPrefix
      ? `${fragmentPrefix}:~:text=${text}`
      : `:~:text=${text}`;

    return url.toString();
  }

  private parseSupportedUrl(href: string): URL | null {
    try {
      const url = new URL(href);

      return REQUIREMENTS_EVIDENCE_LINK_PROTOCOLS.has(url.protocol)
        ? url
        : null;
    } catch {
      return null;
    }
  }

  private buildTextFragmentValue(quote: string): string {
    const normalized = quote.replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
    const clipped = normalized.slice(0, REQUIREMENTS_EVIDENCE_TEXT_FRAGMENT_MAX_LENGTH);

    return encodeURIComponent(clipped);
  }
}
