import { Injectable } from "@nestjs/common";

import type { RequirementsTaskSummaryPage } from "../../../analysis/types/requirements-review/requirements-review.types";
import type { AnalysisScopeExecutionResult } from "../../../sessions/types/analysis-scope/analysis-scope.types";
import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppError } from "../../../../../shared/errors/exceptions/app-error/app-error";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { WikiSlugPolicyService } from "../../../../../sub-modules/wiki/services/wiki-slug-policy/wiki-slug-policy.service";
import type {
  AnalysisDocumentationDraftArtifact,
  AnalysisDocumentationSourceReference,
  AnalysisWikiPublicationArtifact,
} from "../../types/analysis-documentation/analysis-documentation.types";
import { AnalysisWikiPublicationService } from "../analysis-wiki-publication/analysis-wiki-publication.service";
import { AnalysisReviewSummaryWikiContentService } from "./content/analysis-review-summary-wiki-content.service";
import { AnalysisReviewSummaryWikiSourcesService } from "./sources/analysis-review-summary-wiki-sources.service";

@Injectable()
export class AnalysisReviewSummaryWikiService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly slugPolicy: WikiSlugPolicyService,
    private readonly wikiPublication: AnalysisWikiPublicationService,
    private readonly content: AnalysisReviewSummaryWikiContentService,
    private readonly sources: AnalysisReviewSummaryWikiSourcesService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async publishForScope(
    input: Readonly<{
      sessionId: string;
      result: AnalysisScopeExecutionResult;
    }>,
  ): Promise<AnalysisScopeExecutionResult> {
    const review = input.result.requirementsReview;
    if (!review) return input.result;

    const title = this.sources.buildTitle(input.result);
    const rootSlug = this.slugPolicy.normalizeSlug(
      this.config.wiki.summaryPreview.rootSlug,
    );
    const pageSlug = `${rootSlug}/${input.result.plan.root.key.toLowerCase()}`;

    if (!this.config.wiki.summaryPreview.enabled) {
      return this.withTaskSummaryPage(input.result, {
        status: "not_requested", requested: false, title, rootSlug, pageSlug,
        url: null, errorCode: null,
        safeMessage: "Wiki summary preview publication is disabled", completedAt: new Date().toISOString(),
      });
    }

    try {
      const sourceReferences = this.sources.buildReferences(input.result);
      const publication = await this.wikiPublication.publish({
        sessionId: input.sessionId,
        scopeId: input.result.plan.scopeId,
        rootKey: input.result.plan.root.key,
        request: {
          writeConsent: true,
          mode: "update_existing",
          targetRootSlug: this.resolveWriteTargetRoot(rootSlug),
          parentPageSlug: null,
          pageSlug,
          title,
        },
        draft: this.buildDraft(title, input.result, sourceReferences),
      });

      this.logger.info("Wiki task summary preview publication completed", {
        module: "core/module-ai/documentation",
        operation: "wiki_summary_preview_publication",
        sessionId: input.sessionId,
        scopeId: input.result.plan.scopeId,
        rootKey: input.result.plan.root.key,
        status: publication.status,
        pageSlug: publication.pageSlug,
        hasUrl: publication.url !== null,
      });

      return this.withTaskSummaryPage(
        input.result,
        this.toTaskSummaryPage(publication, title, rootSlug),
      );
    } catch (error) {
      return this.withTaskSummaryPage(
        input.result,
        this.failed(input, title, rootSlug, pageSlug, error),
      );
    }
  }

  private buildDraft(
    title: string,
    result: AnalysisScopeExecutionResult,
    sourceReferences: readonly AnalysisDocumentationSourceReference[],
  ): AnalysisDocumentationDraftArtifact {
    const generatedAt = new Date().toISOString();

    return {
      format: "markdown",
      title,
      body: this.content.render({
        title,
        review: result.requirementsReview,
        sourceReferences,
      }),
      decision: {
        status: "product_documentation",
        shouldCreateWikiPage: true,
        confidence: "high",
        reasonCode: "SOVA_QA_SUMMARY_PREVIEW_APPROVED",
        safeMessage:
          "Sova has approval to publish a QA summary preview for analyzed epics.",
        signals: [],
      },
      sourceReferences,
      generatedAt,
    };
  }

  private resolveWriteTargetRoot(summaryRootSlug: string): string {
    const allowedRoot = this.config.wiki.allowedRootSlugs
      .map((slug) => this.slugPolicy.normalizeSlug(slug))
      .find(
        (root) =>
          summaryRootSlug === root || summaryRootSlug.startsWith(`${root}/`),
      );

    return allowedRoot ?? summaryRootSlug;
  }

  private withTaskSummaryPage(
    result: AnalysisScopeExecutionResult,
    page: RequirementsTaskSummaryPage,
  ): AnalysisScopeExecutionResult {
    const review = result.requirementsReview;
    if (!review) return result;

    return {
      ...result,
      requirementsReview: {
        ...review,
        taskSummaryPage: page,
      },
    };
  }

  private toTaskSummaryPage(
    publication: AnalysisWikiPublicationArtifact,
    title: string,
    rootSlug: string,
  ): RequirementsTaskSummaryPage {
    return {
      status: publication.status, requested: publication.requested, title, rootSlug,
      pageSlug: publication.pageSlug, url: publication.url,
      errorCode: publication.errorCode, safeMessage: publication.safeMessage,
      completedAt: publication.completedAt,
    };
  }

  private failed(
    input: Readonly<{ sessionId: string; result: AnalysisScopeExecutionResult }>,
    title: string,
    rootSlug: string,
    pageSlug: string,
    error: unknown,
  ): RequirementsTaskSummaryPage {
    const code = error instanceof AppError
      ? error.code
      : "WIKI_SUMMARY_PREVIEW_FAILED";
    const safeMessage = error instanceof AppError
      ? error.safeMessage
      : "Wiki summary preview publication failed";

    this.logger.warn("Wiki task summary preview publication failed", {
      module: "core/module-ai/documentation",
      operation: "wiki_summary_preview_publication",
      sessionId: input.sessionId,
      scopeId: input.result.plan.scopeId,
      rootKey: input.result.plan.root.key,
      code,
    });

    return {
      status: "failed", requested: true, title, rootSlug, pageSlug,
      url: null, errorCode: code, safeMessage, completedAt: new Date().toISOString(),
    };
  }
}
