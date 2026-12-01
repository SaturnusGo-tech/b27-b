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
export abstract class AnalysisContextAssemblerServiceRuntimeBase {
  protected abstract readonly config: AppConfigService;
  protected abstract readonly formatter: SourceContextFormatterService;
  protected abstract readonly evidenceSegments: SourceEvidenceSegmentBuilderService;
  protected abstract readonly logger: StructuredLoggerService;
  public abstract assemble(input: AssembleAnalysisContextInput): SourceContext;
  protected abstract logContextAssembly(
      input: AssembleAnalysisContextInput,
      context: SourceContext,
      wasTruncated: boolean,
    ): void;
  protected abstract countBy(values: readonly string[]): Readonly<Record<string, number>>;
  protected abstract sum(values: readonly number[]): number;
  protected abstract safeHost(value: string): string | null;
  protected abstract buildWarnings(
      input: AssembleAnalysisContextInput,
      wasTruncated: boolean,
    ): readonly SourceContextWarning[];
  protected abstract aggregateDocumentationWarnings(
      warnings: AssembleAnalysisContextInput["documentationWarnings"],
    ): readonly SourceContextWarning[];
  protected abstract resolvePrimarySourceIds(
      documentationSourceIds: readonly string[],
      trackerSourceIds: readonly string[],
    ): readonly string[];
  protected abstract uniqueSourceIds(values: readonly string[]): readonly string[];
}
