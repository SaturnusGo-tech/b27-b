import { Injectable } from "@nestjs/common";

import { WikiApiClientService } from "../../../../../sub-modules/wiki/services/wiki-api-client/wiki-api-client.service";
import { WikiDocumentationDesignService } from "../../../../../sub-modules/wiki/services/wiki-documentation-design/wiki-documentation-design.service";
import { WikiSlugPolicyService } from "../../../../../sub-modules/wiki/services/wiki-slug-policy/wiki-slug-policy.service";
import { AppError } from "../../../../../shared/errors/exceptions/app-error/app-error";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type {
  AnalysisDocumentationDraftArtifact,
  AnalysisWikiDocumentationRequest,
  AnalysisWikiPublicationArtifact,
} from "../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisWikiPublicationServiceSlugBase } from "./slug/analysis-wiki-publication-slug.base";

@Injectable()
export class AnalysisWikiPublicationService extends AnalysisWikiPublicationServiceSlugBase {
  public constructor(
      protected readonly wiki: WikiApiClientService,
      protected readonly slugPolicy: WikiSlugPolicyService,
      protected readonly wikiDesign: WikiDocumentationDesignService,
      protected readonly logger: StructuredLoggerService,
    ) {
      super();
    }
}
