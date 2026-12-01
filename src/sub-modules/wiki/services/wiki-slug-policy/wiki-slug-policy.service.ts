import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../shared/config/services/app-config/app-config.service";
import { DomainValidationError } from "../../../../shared/errors/exceptions/validation/validation.error";

@Injectable()
export class WikiSlugPolicyService {
  public constructor(private readonly config: AppConfigService) {}

  normalizeSlug(value: string): string {
    return value
      .trim()
      .replace(/^\/+|\/+$/g, "")
      .replace(/\/{2,}/g, "/")
      .toLowerCase();
  }

  slugifyTitle(title: string): string {
    const slug = title
      .trim()
      .toLowerCase()
      .replace(/ё/g, "e")
      .replace(/[^a-z0-9а-я_-]+/giu, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-+|-+$/g, "");

    if (!slug) {
      throw new DomainValidationError(
        "WIKI_PAGE_TITLE_SLUG_EMPTY",
        "Wiki page title cannot be converted to a safe slug",
      );
    }

    return slug;
  }

  assertWriteAllowed(targetRootSlug: string, pageSlug: string): void {
    const root = this.normalizeSlug(targetRootSlug);
    const page = this.normalizeSlug(pageSlug);
    const allowedRoots = this.config.wiki.allowedRootSlugs.map((slug) =>
      this.normalizeSlug(slug),
    );

    if (!this.config.wiki.writeEnabled) {
      throw new DomainValidationError(
        "WIKI_WRITE_DISABLED_BY_CONFIG",
        "Wiki write is disabled by backend configuration",
      );
    }

    if (allowedRoots.length === 0) {
      throw new DomainValidationError(
        "WIKI_ALLOWED_ROOTS_NOT_CONFIGURED",
        "Wiki write allowlist is not configured",
      );
    }

    if (!allowedRoots.includes(root)) {
      throw new DomainValidationError(
        "WIKI_TARGET_ROOT_NOT_ALLOWED",
        "Wiki target root is not allowed for Sova writes",
        { targetRootSlug: root },
      );
    }

    if (page !== root && !page.startsWith(`${root}/`)) {
      throw new DomainValidationError(
        "WIKI_PAGE_OUTSIDE_ALLOWED_ROOT",
        "Wiki page slug is outside the allowed root",
        { targetRootSlug: root },
      );
    }
  }
}
