import { AnalysisMode } from "../../../../sessions/types/analysis-mode/analysis-mode";
import { AnalysisTemplateCatalogService } from "../../../services/analysis-template-catalog/analysis-template-catalog.service";
import { AnalysisTemplateResolverService } from "../../../services/analysis-template-resolver/analysis-template-resolver.service";

describe("analysis template selection", () => {
  it("does not expose linked scope context as a user-selectable product template", () => {
    const catalog = new AnalysisTemplateCatalogService();

    expect(catalog.listPublic().map((template) => template.code)).not.toContain(
      "linked_scope_context_review",
    );
  });

  it("keeps legacy linked scope context requests compatible by mapping them to the default template", () => {
    const catalog = new AnalysisTemplateCatalogService();
    const resolver = new AnalysisTemplateResolverService(catalog);

    expect(
      resolver.resolveForCreate(
        "linked_scope_context_review",
        AnalysisMode.RequirementsReview,
      ),
    ).toEqual({
      code: "standard_product_review",
      version: "1.0.0",
    });
  });
});
