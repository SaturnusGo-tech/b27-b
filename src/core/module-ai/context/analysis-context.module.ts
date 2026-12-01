import { Module } from "@nestjs/common";

import { AppConfigModule } from "../../../shared/config/app-config.module";
import { AnalysisContextAssemblerService } from "./services/analysis-context-assembler/analysis-context-assembler.service";
import { AnalysisContextCollectionComposerService } from "./services/analysis-context-collection-composer/analysis-context-collection-composer.service";
import { SourceContextFormatterService } from "./services/source-context-formatter/source-context-formatter.service";
import { SourceEvidenceSegmentBuilderService } from "./services/source-evidence-segment-builder/source-evidence-segment-builder.service";

@Module({
  imports: [AppConfigModule],
  providers: [
    AnalysisContextAssemblerService,
    AnalysisContextCollectionComposerService,
    SourceContextFormatterService,
    SourceEvidenceSegmentBuilderService,
  ],
  exports: [
    AnalysisContextAssemblerService,
    AnalysisContextCollectionComposerService,
    SourceContextFormatterService,
  ],
})
export class AnalysisContextModule {}
