import { AnalysisWikiPublicationService } from "../../../services/analysis-wiki-publication/analysis-wiki-publication.service";
import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationDraftArtifact,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import { WikiSlugPolicyService } from "../../../../../../sub-modules/wiki/services/wiki-slug-policy/wiki-slug-policy.service";
import type { WikiApiClientService } from "../../../../../../sub-modules/wiki/services/wiki-api-client/wiki-api-client.service";
import type { WikiDocumentationDesignService } from "../../../../../../sub-modules/wiki/services/wiki-documentation-design/wiki-documentation-design.service";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";

describe("AnalysisWikiPublicationService", () => {
  it("builds page slug from target root and title for create_page", async () => {
    const { service, wiki } = createService();

    const result = await service.publish({
      sessionId: "session-1",
      scopeId: "scope:SOVA-29",
      rootKey: "SOVA-29",
      request: {
        writeConsent: true,
        mode: "create_page",
        targetRootSlug:
          "docs",
        parentPageSlug: null,
        pageSlug: null,
        title: "SOVA-29",
      },
      draft: makeDraft("SOVA-29"),
    });

    expect(wiki.suggestSlug).toHaveBeenCalledWith(
      "docs",
      "SOVA-29",
      "session-1",
    );
    expect(wiki.createPage).toHaveBeenCalledWith({
      title: "SOVA-29",
      slug: "docs/sova-29",
      body: "# Designed Wiki page\n\n# Draft",
      design: expect.objectContaining({ profileId: "product_feature_review" }),
    }, "session-1");
    expect(result).toMatchObject({
      status: "created",
      pageSlug:
        "docs/sova-29",
    });
  });

  it("keeps page slug required for update_existing", async () => {
    const { service, wiki } = createService();

    const result = await service.publish({
      sessionId: "session-1",
      scopeId: "scope:SOVA-29",
      rootKey: "SOVA-29",
      request: {
        writeConsent: true,
        mode: "update_existing",
        targetRootSlug:
          "docs",
        parentPageSlug: null,
        pageSlug: null,
        title: "SOVA-29",
      },
      draft: makeDraft("SOVA-29"),
    });

    expect(wiki.createPage).not.toHaveBeenCalled();
    expect(wiki.updatePage).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "blocked_by_policy",
      errorCode: "WIKI_PAGE_SLUG_REQUIRED",
    });
  });

  it("skips Wiki write when documentation decision says product docs are not applicable", async () => {
    const { service, wiki } = createService();

    const result = await service.publish({
      sessionId: "session-1",
      scopeId: "scope:INFRA-1",
      rootKey: "INFRA-1",
      request: {
        writeConsent: true,
        mode: "create_page",
        targetRootSlug:
          "docs",
        parentPageSlug: null,
        pageSlug: null,
        title: "INFRA-1",
      },
      draft: makeDraft("INFRA-1", {
        status: "not_applicable",
        shouldCreateWikiPage: false,
        confidence: "high",
        reasonCode: "DOCUMENTATION_TECHNICAL_SCOPE_ONLY",
        safeMessage:
          "Wiki-документация не создавалась: scope похож на техническую работу.",
        signals: [],
      }),
    });

    expect(wiki.findPageBySlug).not.toHaveBeenCalled();
    expect(wiki.createPage).not.toHaveBeenCalled();
    expect(wiki.updatePage).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "skipped",
      requested: true,
      errorCode: "DOCUMENTATION_TECHNICAL_SCOPE_ONLY",
    });
  });
});

function createService(): {
  service: AnalysisWikiPublicationService;
  wiki: Readonly<{
    findPageBySlug: jest.Mock;
    suggestSlug: jest.Mock;
    createPage: jest.Mock;
    updatePage: jest.Mock;
  }>;
} {
  const wiki = {
    findPageBySlug: jest.fn(async (_slug: string) => ({ page: null })),
    suggestSlug: jest.fn(async (root: string, title: string) => ({
      slug: `${root}/${title.toLowerCase()}`,
      relativeSlug: title.toLowerCase(),
      occupied: false,
      suggestions: [],
    })),
    createPage: jest.fn(async (input: Readonly<{
      title: string;
      slug: string;
      body: string;
    }>) => ({
      id: "42",
      slug: input.slug,
      title: input.title,
      url: `https://docs.example.org/${input.slug}/`,
      isDraft: false,
    })),
    updatePage: jest.fn(),
  };

  const service = new AnalysisWikiPublicationService(
    wiki as unknown as WikiApiClientService,
    new WikiSlugPolicyService({
      wiki: {
        writeEnabled: true,
        allowedRootSlugs: [
          "docs",
        ],
      },
    } as unknown as AppConfigService),
    {
      design: jest.fn((input: Readonly<{
        title: string;
        markdownBody: string;
      }>) => ({
        title: input.title,
        content: `# Designed Wiki page\n\n${input.markdownBody}`,
        design: {
          profileId: "product_feature_review",
          profileLabel: "product feature Wiki documentation",
          selectedReason: "test design",
          templateId: null,
          templateKey: null,
          templateMode: "markdown",
          templateSource: "none",
          openApiOperations: [],
        },
      })),
    } as unknown as WikiDocumentationDesignService,
    {
      info: jest.fn(),
      warn: jest.fn(),
    } as unknown as StructuredLoggerService,
  );

  return { service, wiki };
}

function makeDraft(
  title: string,
  decision: AnalysisDocumentationDecision = productDecision(),
): AnalysisDocumentationDraftArtifact {
  return {
    format: "markdown",
    title,
    body: "# Draft",
    decision,
    sourceReferences: [],
    generatedAt: "2026-06-06T00:00:00.000Z",
  };
}

function productDecision(): AnalysisDocumentationDecision {
  return {
    status: "product_documentation",
    shouldCreateWikiPage: true,
    confidence: "high",
    reasonCode: "DOCUMENTATION_PRODUCT_SCOPE_DETECTED",
    safeMessage: "Wiki-документация применима.",
    signals: [],
  };
}
