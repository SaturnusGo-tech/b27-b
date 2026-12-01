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
export abstract class AnalysisWikiPublicationServiceRuntimeBase {
  protected abstract readonly wiki: WikiApiClientService;
  protected abstract readonly slugPolicy: WikiSlugPolicyService;
  protected abstract readonly wikiDesign: WikiDocumentationDesignService;
  protected abstract readonly logger: StructuredLoggerService;
  abstract publish(input: Readonly<{
      sessionId: string;
      scopeId: string;
      rootKey: string;
      request: AnalysisWikiDocumentationRequest;
      draft: AnalysisDocumentationDraftArtifact;
    }>): Promise<AnalysisWikiPublicationArtifact>;
  protected abstract notRequested(
      request: AnalysisWikiDocumentationRequest,
    ): AnalysisWikiPublicationArtifact;
  protected abstract skippedByDocumentationDecision(input: Readonly<{
      sessionId: string;
      scopeId: string;
      rootKey: string;
      request: AnalysisWikiDocumentationRequest;
      draft: AnalysisDocumentationDraftArtifact;
    }>): AnalysisWikiPublicationArtifact;
  protected abstract required(value: string | null, code: string, message: string): string;
  protected abstract resolvePageSlug(
      request: AnalysisWikiDocumentationRequest,
      root: string,
      title: string,
      sessionId: string,
    ): Promise<string>;
  protected abstract fallbackPageSlug(input: Readonly<{
      request: AnalysisWikiDocumentationRequest;
      draft: AnalysisDocumentationDraftArtifact;
    }>): string | null;
}
