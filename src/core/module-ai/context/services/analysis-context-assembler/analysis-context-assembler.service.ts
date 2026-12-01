import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import {
  SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
  SOURCE_CONTEXT_WARNING_MESSAGE_AI_CONTEXT_TRUNCATED,
} from "../../constants/source-context/source-context.constants";
import type { AssembleAnalysisContextInput } from "../../types/source-context/assembler/analysis-context-assembler.types";
import type {
  SourceContext,
  SourceContextWarning,
} from "../../types/source-context/model/source-context.types";
import { SourceContextFormatterService } from "../source-context-formatter/source-context-formatter.service";
import { SourceEvidenceSegmentBuilderService } from "../source-evidence-segment-builder/source-evidence-segment-builder.service";
import { AnalysisContextAssemblerServiceWarningsBase } from "./warnings/analysis-context-assembler-warnings.base";

@Injectable()
export class AnalysisContextAssemblerService extends AnalysisContextAssemblerServiceWarningsBase {
  public constructor(
      protected readonly config: AppConfigService,
      protected readonly formatter: SourceContextFormatterService,
      protected readonly evidenceSegments: SourceEvidenceSegmentBuilderService,
      protected readonly logger: StructuredLoggerService,
    ) {
      super();
    }
}
