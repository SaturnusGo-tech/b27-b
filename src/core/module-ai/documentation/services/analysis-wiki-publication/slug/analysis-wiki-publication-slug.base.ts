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
import { AnalysisWikiPublicationServiceDecisionBase } from "../decision/analysis-wiki-publication-decision.base";

export abstract class AnalysisWikiPublicationServiceSlugBase extends AnalysisWikiPublicationServiceDecisionBase {
  protected fallbackPageSlug(input: Readonly<{
      request: AnalysisWikiDocumentationRequest;
      draft: AnalysisDocumentationDraftArtifact;
    }>): string | null {
      if (!input.request.targetRootSlug) {
        return input.request.pageSlug;
      }
  
      const title = input.request.title ?? input.draft.title;
      return `${this.slugPolicy.normalizeSlug(input.request.targetRootSlug)}/${this.slugPolicy.slugifyTitle(title)}`;
    }
}
