import { Injectable } from "@nestjs/common";

import { WikiApiClientService } from "../../../../../../sub-modules/wiki/services/wiki-api-client/wiki-api-client.service";
import { WikiDocumentationDesignService } from "../../../../../../sub-modules/wiki/services/wiki-documentation-design/wiki-documentation-design.service";
import { WikiSlugPolicyService } from "../../../../../../sub-modules/wiki/services/wiki-slug-policy/wiki-slug-policy.service";
import { AppError } from "../../../../../../shared/errors/exceptions/app-error/app-error";
import { DomainValidationError } from "../../../../../../shared/errors/exceptions/validation/validation.error";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { WikiRenderedDocumentationPage } from "../../../../../../sub-modules/wiki/types/wiki-design/wiki-design.types";
import type {
  AnalysisDocumentationDraftArtifact,
  AnalysisWikiDocumentationRequest,
  AnalysisWikiPublicationArtifact,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisWikiPublicationServiceRuntimeBase } from "../runtime/analysis-wiki-publication-runtime.base";

export abstract class AnalysisWikiPublicationServicePublicationBase extends AnalysisWikiPublicationServiceRuntimeBase {
  async publish(input: Readonly<{
      sessionId: string;
      scopeId: string;
      rootKey: string;
      request: AnalysisWikiDocumentationRequest;
      draft: AnalysisDocumentationDraftArtifact;
    }>): Promise<AnalysisWikiPublicationArtifact> {
      if (!input.request.writeConsent || input.request.mode === "draft_only") {
        return this.notRequested(input.request);
      }
  
      if (!input.draft.decision.shouldCreateWikiPage) {
        return this.skippedByDocumentationDecision(input);
      }
  
      try {
        const targetRootSlug = this.required(
          input.request.targetRootSlug,
          "WIKI_TARGET_ROOT_REQUIRED",
          "Wiki target root slug is required for write mode",
        );
        const title = input.request.title ?? input.draft.title;
        const root = this.slugPolicy.normalizeSlug(targetRootSlug);
        const slug = await this.resolvePageSlug(input.request, root, title, input.sessionId);
        this.slugPolicy.assertWriteAllowed(root, slug);
        const designedPage = await this.designPage(input, title);
  
        const existing = await this.wiki.findPageBySlug(slug, input.sessionId);
        if (input.request.mode === "create_page" && existing.page) {
          return {
            status: "conflict",
            mode: input.request.mode,
            requested: true,
            pageSlug: slug,
            url: existing.page.url,
            errorCode: "WIKI_PAGE_ALREADY_EXISTS",
            safeMessage:
              "Wiki page already exists and create_page mode does not allow overwrite",
            completedAt: new Date().toISOString(),
          };
        }
  
        const writtenPage =
          input.request.mode === "update_existing" && existing.page?.id
            ? await this.wiki.updatePage(existing.page.id, {
                title,
                slug,
                body: designedPage.content,
                design: designedPage.design,
              }, input.sessionId)
            : await this.wiki.createPage({
                title,
                slug,
                body: designedPage.content,
                design: designedPage.design,
              }, input.sessionId);
  
        this.logger.info("Wiki documentation publication completed", {
          module: "core/module-ai/documentation",
          operation: "wiki_publication",
          sessionId: input.sessionId,
          scopeId: input.scopeId,
          rootKey: input.rootKey,
          mode: input.request.mode,
          status:
            input.request.mode === "update_existing" && existing.page
              ? "updated"
              : "created",
          pageSlug: slug,
          wikiDesignProfile: designedPage.design.profileId,
          wikiTemplateId: designedPage.design.templateId,
          wikiTemplateMode: designedPage.design.templateMode,
          wikiTemplateSource: designedPage.design.templateSource,
          wikiOpenApiOperations: designedPage.design.openApiOperations,
        });
  
        return {
          status:
            input.request.mode === "update_existing" && existing.page
              ? "updated"
              : "created",
          mode: input.request.mode,
          requested: true,
          pageSlug: writtenPage.slug || slug,
          url: writtenPage.url,
          errorCode: null,
          safeMessage: null,
          completedAt: new Date().toISOString(),
        };
      } catch (error) {
        const code = error instanceof AppError ? error.code : "WIKI_WRITE_FAILED";
        const safeMessage =
          error instanceof AppError
            ? error.safeMessage
            : "Wiki documentation write failed";
  
        this.logger.warn("Wiki documentation publication failed", {
          module: "core/module-ai/documentation",
          operation: "wiki_publication",
          sessionId: input.sessionId,
          scopeId: input.scopeId,
          rootKey: input.rootKey,
          code,
          mode: input.request.mode,
        });
  
        return {
          status:
            error instanceof DomainValidationError
              ? "blocked_by_policy"
              : "failed",
          mode: input.request.mode,
          requested: true,
          pageSlug: input.request.pageSlug ?? this.fallbackPageSlug(input),
          url: null,
          errorCode: code,
          safeMessage,
          completedAt: new Date().toISOString(),
        };
      }
    }

    private async designPage(
      input: Readonly<{
        rootKey: string;
        draft: AnalysisDocumentationDraftArtifact;
      }>,
      title: string,
    ): Promise<WikiRenderedDocumentationPage> {
      if (input.draft.decision.reasonCode === "SOVA_QA_SUMMARY_PREVIEW_APPROVED") {
        return {
          title,
          content: input.draft.body,
          design: {
            profileId: "qa_summary_preview",
            profileLabel: "QA summary preview",
            selectedReason:
              "разбор задачи для QA публикуется как готовый markdown без продуктового Wiki-шаблона",
            templateId: null,
            templateKey: null,
            templateMode: "markdown",
            templateSource: "none",
            openApiOperations: [],
          },
        };
      }

      return this.wikiDesign.design({
        rootKey: input.rootKey,
        title,
        markdownBody: input.draft.body,
        decisionStatus: input.draft.decision.status,
        sourceReferencesCount: input.draft.sourceReferences.length,
        generatedAt: input.draft.generatedAt,
      });
    }
}
