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
import { AnalysisContextAssemblerServiceLoggingBase } from "../logging/analysis-context-assembler-logging.base";

export abstract class AnalysisContextAssemblerServiceWarningsBase extends AnalysisContextAssemblerServiceLoggingBase {
  protected buildWarnings(
      input: AssembleAnalysisContextInput,
      wasTruncated: boolean,
    ): readonly SourceContextWarning[] {
      const warnings: SourceContextWarning[] = [
        ...this.aggregateDocumentationWarnings(input.documentationWarnings),
        ...input.tracker.warnings.map((warning) => ({
          code: warning.code,
          message: warning.message,
          ...(warning.taskKey ? { sourceId: `tracker:${warning.taskKey}` } : {}),
        })),
      ];
  
      if (wasTruncated) {
        warnings.push({
          code: SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
          message: SOURCE_CONTEXT_WARNING_MESSAGE_AI_CONTEXT_TRUNCATED,
        });
      }
  
      return warnings;
    }
  protected aggregateDocumentationWarnings(
      warnings: AssembleAnalysisContextInput["documentationWarnings"],
    ): readonly SourceContextWarning[] {
      const grouped = new Map<string, SourceContextWarning & { count: number }>();
  
      for (const warning of warnings) {
        const key = `${warning.code}\u0000${warning.message}`;
        const current = grouped.get(key);
  
        if (current) {
          grouped.set(key, {
            ...current,
            count: current.count + 1,
            sourceId: undefined,
          });
          continue;
        }
  
        grouped.set(key, {
          code: warning.code,
          message: warning.message,
          sourceId: warning.sourceId,
          count: 1,
        });
      }
  
      return [...grouped.values()].map((warning) => ({
        code: warning.code,
        message: warning.count > 1
          ? `${warning.message} (${warning.count} источников)`
          : warning.message,
        ...(warning.count === 1 && warning.sourceId ? { sourceId: warning.sourceId } : {}),
      }));
    }
  protected resolvePrimarySourceIds(
      documentationSourceIds: readonly string[],
      trackerSourceIds: readonly string[],
    ): readonly string[] {
      return documentationSourceIds.length > 0
        ? this.uniqueSourceIds(documentationSourceIds)
        : this.uniqueSourceIds(trackerSourceIds);
    }
  protected uniqueSourceIds(values: readonly string[]): readonly string[] {
      return [...new Set(values)];
    }
}
