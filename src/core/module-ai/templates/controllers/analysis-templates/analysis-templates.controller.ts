import { Body, Controller, Get, Post } from "@nestjs/common";

import type { AnalysisTemplateApplicabilityAssessment } from "../../types/analysis-template-applicability/analysis-template-applicability.types";
import type { AnalysisTemplateCatalogItem } from "../../types/analysis-template/analysis-template.types";
import { AssessAnalysisTemplateApplicabilityDto } from "../../dto/assess-analysis-template-applicability/assess-analysis-template-applicability.dto";
import { AnalysisTemplateApplicabilityEvaluatorService } from "../../services/analysis-template-applicability-evaluator/analysis-template-applicability-evaluator.service";
import { AnalysisTemplateCatalogService } from "../../services/analysis-template-catalog/analysis-template-catalog.service";

@Controller("api/analysis/templates")
export class AnalysisTemplatesController {
  public constructor(
    private readonly catalog: AnalysisTemplateCatalogService,
    private readonly applicability: AnalysisTemplateApplicabilityEvaluatorService,
  ) {}

  @Get()
  list(): readonly AnalysisTemplateCatalogItem[] {
    return this.catalog.listPublic();
  }

  @Post("applicability")
  assess(
    @Body() dto: AssessAnalysisTemplateApplicabilityDto,
  ): AnalysisTemplateApplicabilityAssessment {
    return this.applicability.evaluateCreateRequest({
      trackerReferences: dto.trackerReferences.map((item) => ({
        reference: item.reference.trim(),
        includeChildTasks: item.includeChildTasks,
      })),
      documentationBindings: (dto.documentationBindings ?? []).map((item) => ({
        documentationUrl: item.documentationUrl.trim(),
        trackerReference: item.trackerReference.trim(),
      })),
      mode: dto.mode,
      ...(dto.templateCode ? { templateCode: dto.templateCode } : {}),
    }).assessment;
  }
}
