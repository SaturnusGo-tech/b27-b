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
import { AnalysisContextAssemblerServiceAssemblyBase } from "../assembly/analysis-context-assembler-assembly.base";

export abstract class AnalysisContextAssemblerServiceLoggingBase extends AnalysisContextAssemblerServiceAssemblyBase {
  protected logContextAssembly(
      input: AssembleAnalysisContextInput,
      context: SourceContext,
      wasTruncated: boolean,
    ): void {
      const fields = {
        module: "core/module-ai/context",
        operation: "analysis_context_assembly",
        trackerTasksCount: context.trackerTasks.length,
        trackerMissesCount: context.trackerMisses.length,
        trackerWarningsCount: context.trackerWarnings.length,
        documentationBindingsCount: context.documentationBindings.length,
        documentationWarningsCount: input.documentationWarnings.length,
        evidenceSegmentsCount: context.evidenceSegments.length,
        aiContextChars: context.aiContextText.length,
        aiContextWasTruncated: wasTruncated,
        maxSourceContextChars: this.config.analysisLimits.maxSourceContextChars,
        sourceIndex: {
          primarySourceIdsCount: context.sourceIndex.primarySourceIds.length,
          usedSourceIdsCount: context.sourceIndex.usedSourceIds.length,
        },
        evidenceByKind: this.countBy(
          context.evidenceSegments.map((segment) => segment.evidenceKind),
        ),
        trackerSources: context.trackerTasks.map((task) => ({
          key: task.key,
          sourceId: task.sourceId,
          titleChars: task.title.length,
          descriptionChars: task.description.length,
          commentsCount: task.comments.length,
          commentTextChars: this.sum(task.comments.map((comment) => comment.text.length)),
          historySignalsCount: task.historySignals.length,
          linksCount: task.links.length,
          status: task.status,
          issueType: task.issueType,
          parentKey: task.parentKey,
          epicKey: task.epicKey,
        })),
        documentationSources: context.documentationBindings.map((binding) => ({
          sourceId: binding.documentation.sourceId,
          trackerKey: binding.trackerKey,
          sourceKind: binding.sourceKind,
          contentType: binding.documentation.contentType,
          textChars: binding.documentation.text.length,
          truncated: binding.documentation.truncated,
          finalHost: this.safeHost(binding.documentation.finalUrl),
        })),
        trackerMisses: context.trackerMisses,
        trackerWarningCodes: context.trackerWarnings.map((warning) => warning.code),
        documentationWarningCodes: this.countBy(
          input.documentationWarnings.map((warning) => warning.code),
        ),
        contextWarningCodes: context.warnings.map((warning) => warning.code),
      };
  
      if (context.evidenceSegments.length === 0) {
        this.logger.warn("Analysis source context has no evidence segments", fields);
        return;
      }
  
      this.logger.info("Analysis source context assembled", fields);
    }
  protected countBy(values: readonly string[]): Readonly<Record<string, number>> {
      return values.reduce<Record<string, number>>((accumulator, value) => {
        accumulator[value] = (accumulator[value] ?? 0) + 1;
        return accumulator;
      }, {});
    }
  protected sum(values: readonly number[]): number {
      return values.reduce((total, value) => total + value, 0);
    }
  protected safeHost(value: string): string | null {
      try {
        return new URL(value).hostname;
      } catch {
        return null;
      }
    }
}
