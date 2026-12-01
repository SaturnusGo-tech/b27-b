import { Injectable } from "@nestjs/common";

import { WikiApiClientService } from "../../../../../../sub-modules/wiki/services/wiki-api-client/wiki-api-client.service";
import { WikiDocumentationDesignService } from "../../../../../../sub-modules/wiki/services/wiki-documentation-design/wiki-documentation-design.service";
import { WikiSlugPolicyService } from "../../../../../../sub-modules/wiki/services/wiki-slug-policy/wiki-slug-policy.service";
import { AppError } from "../../../../../../shared/errors/exceptions/app-error/app-error";
import { DomainValidationError } from "../../../../../../shared/errors/exceptions/validation/validation.error";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type {
  AnalysisDocumentationDraftArtifact,
  AnalysisWikiDocumentationRequest,
  AnalysisWikiPublicationArtifact,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisWikiPublicationServicePublicationBase } from "../publication/analysis-wiki-publication-publication.base";

export abstract class AnalysisWikiPublicationServiceDecisionBase extends AnalysisWikiPublicationServicePublicationBase {
  protected notRequested(
      request: AnalysisWikiDocumentationRequest,
    ): AnalysisWikiPublicationArtifact {
      return {
        status: "not_requested",
        mode: request.mode,
        requested: false,
        pageSlug: request.pageSlug,
        url: null,
        errorCode: null,
        safeMessage: null,
        completedAt: new Date().toISOString(),
      };
    }
  protected skippedByDocumentationDecision(input: Readonly<{
      sessionId: string;
      scopeId: string;
      rootKey: string;
      request: AnalysisWikiDocumentationRequest;
      draft: AnalysisDocumentationDraftArtifact;
    }>): AnalysisWikiPublicationArtifact {
      this.logger.info("Wiki documentation publication skipped by decision", {
        module: "core/module-ai/documentation",
        operation: "wiki_publication",
        sessionId: input.sessionId,
        scopeId: input.scopeId,
        rootKey: input.rootKey,
        mode: input.request.mode,
        decisionStatus: input.draft.decision.status,
        reasonCode: input.draft.decision.reasonCode,
        confidence: input.draft.decision.confidence,
      });
  
      return {
        status: "skipped",
        mode: input.request.mode,
        requested: true,
        pageSlug: input.request.pageSlug,
        url: null,
        errorCode: input.draft.decision.reasonCode,
        safeMessage: input.draft.decision.safeMessage,
        completedAt: new Date().toISOString(),
      };
    }
  protected required(value: string | null, code: string, message: string): string {
      if (value?.trim()) return value.trim();
      throw new DomainValidationError(code, message);
    }
  protected async resolvePageSlug(
      request: AnalysisWikiDocumentationRequest,
      root: string,
      title: string,
      sessionId: string,
    ): Promise<string> {
      if (request.pageSlug?.trim()) {
        return this.slugPolicy.normalizeSlug(request.pageSlug);
      }
  
      if (request.mode === "update_existing") {
        throw new DomainValidationError(
          "WIKI_PAGE_SLUG_REQUIRED",
          "Wiki page slug is required for update_existing mode",
        );
      }
  
      const suggested = await this.wiki.suggestSlug(root, title, sessionId);
      const candidate =
        !suggested.occupied && suggested.slug
          ? suggested.slug
          : suggested.suggestions[0] ?? null;
  
      return this.slugPolicy.normalizeSlug(
        candidate ?? `${root}/${this.slugPolicy.slugifyTitle(title)}`,
      );
    }
}
