import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import {
  SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
  SOURCE_CONTEXT_WARNING_MESSAGE_AI_CONTEXT_TRUNCATED,
} from "../../../constants/source-context/source-context.constants";
import type { AssembleAnalysisContextInput } from "../../../types/source-context/assembler/analysis-context-assembler.types";
import type {
  SourceContext,
  SourceContextWarning,
} from "../../../types/source-context/model/source-context.types";
import { SourceContextFormatterService } from "../../source-context-formatter/source-context-formatter.service";
import { SourceEvidenceSegmentBuilderService } from "../../source-evidence-segment-builder/source-evidence-segment-builder.service";
import { AnalysisContextAssemblerServiceRuntimeBase } from "../runtime/analysis-context-assembler-runtime.base";

export abstract class AnalysisContextAssemblerServiceAssemblyBase extends AnalysisContextAssemblerServiceRuntimeBase {
  public assemble(input: AssembleAnalysisContextInput): SourceContext {
      const documentationSourceIds = input.documentationBindings.map(
        (binding) => binding.documentation.sourceId,
      );
      const trackerSourceIds = input.tracker.tasks.map((task) => task.sourceId);
  
      const evidenceSegments = this.evidenceSegments.build({
        documentationBindings: input.documentationBindings,
        trackerTasks: input.tracker.tasks,
      });
  
      const formatted = this.formatter.format({
        documentationBindings: input.documentationBindings,
        scopeReferences: input.tracker.scopeReferences,
        trackerTasks: input.tracker.tasks,
        evidenceSegments,
        maxChars: this.config.analysisLimits.maxSourceContextChars,
      });
  
      const warnings = this.buildWarnings(input, formatted.wasTruncated);
  
      const context = {
        documentationBindings: input.documentationBindings,
        trackerScopeReferences: input.tracker.scopeReferences,
        trackerTasks: input.tracker.tasks,
        trackerMisses: input.tracker.missedTasks,
        trackerWarnings: input.tracker.warnings,
        evidenceSegments,
        sourceIndex: {
          primarySourceIds: this.resolvePrimarySourceIds(
            documentationSourceIds,
            trackerSourceIds,
          ),
          usedSourceIds: this.uniqueSourceIds([
            ...documentationSourceIds,
            ...trackerSourceIds,
          ]),
        },
        warnings,
        aiContextText: formatted.text,
        assembledAt: new Date().toISOString(),
      };
  
      this.logContextAssembly(input, context, formatted.wasTruncated);
  
      return context;
    }
}
