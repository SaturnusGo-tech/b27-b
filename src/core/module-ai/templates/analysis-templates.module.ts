import { Module } from "@nestjs/common";

import { DocumentationAcquisitionModule } from "../../../sub-modules/documentation/acquisition/documentation-acquisition.module";
import { SourceReferencesModule } from "../../../sub-modules/sources/references/source-references.module";
import { AnalysisTemplatesController } from "./controllers/analysis-templates/analysis-templates.controller";
import { AnalysisTemplateApplicabilityEvaluatorService } from "./services/analysis-template-applicability-evaluator/analysis-template-applicability-evaluator.service";
import { AnalysisTemplateApplicabilityService } from "./services/analysis-template-applicability/analysis-template-applicability.service";
import { AnalysisTemplateCatalogService } from "./services/analysis-template-catalog/analysis-template-catalog.service";
import { AnalysisTemplateResolverService } from "./services/analysis-template-resolver/analysis-template-resolver.service";
import { AnalysisTemplateTopologyResolverService } from "./services/analysis-template-topology-resolver/analysis-template-topology-resolver.service";

@Module({
  imports: [DocumentationAcquisitionModule, SourceReferencesModule],
  controllers: [AnalysisTemplatesController],
  providers: [
    AnalysisTemplateCatalogService,
    AnalysisTemplateResolverService,
    AnalysisTemplateTopologyResolverService,
    AnalysisTemplateApplicabilityService,
    AnalysisTemplateApplicabilityEvaluatorService,
  ],
  exports: [
    AnalysisTemplateResolverService,
    AnalysisTemplateTopologyResolverService,
    AnalysisTemplateApplicabilityEvaluatorService,
  ],
})
export class AnalysisTemplatesModule {}
