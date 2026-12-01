import { Injectable } from "@nestjs/common";

import { ConfigurationError } from "../../../../../shared/errors/exceptions/configuration/configuration.error";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type {
  AnalysisTemplateSelection,
  ResolvedAnalysisTemplate,
} from "../../types/analysis-template/analysis-template.types";
import type { AnalysisTemplateCode } from "../../types/analysis-template-code/analysis-template-code";
import { AnalysisTemplateCatalogService } from "../analysis-template-catalog/analysis-template-catalog.service";
import { DEFAULT_ANALYSIS_TEMPLATE_CODE } from "../../constants/analysis-template-code/analysis-template-code.constants";

const LEGACY_LINKED_SCOPE_CONTEXT_TEMPLATE_CODE: AnalysisTemplateCode =
  "linked_scope_context_review";

@Injectable()
export class AnalysisTemplateResolverService {
  public constructor(private readonly catalog: AnalysisTemplateCatalogService) {}

  resolveForCreate(
    code: AnalysisTemplateCode | undefined,
    mode: AnalysisMode,
  ): AnalysisTemplateSelection {
    if (!code) {
      const template = this.catalog.getDefault();
      if (!template.supportedModes.includes(mode)) {
        throw new DomainValidationError(
          "ANALYSIS_TEMPLATE_MODE_UNSUPPORTED",
          "Selected analysis template does not support the requested analysis mode",
        );
      }

      return { code: template.code, version: template.version };
    }

    const effectiveCode =
      code === LEGACY_LINKED_SCOPE_CONTEXT_TEMPLATE_CODE
        ? DEFAULT_ANALYSIS_TEMPLATE_CODE
        : code;
    const template = this.catalog.getCurrent(effectiveCode);

    if (!template) {
      throw new DomainValidationError(
        "ANALYSIS_TEMPLATE_UNKNOWN",
        "Selected analysis template is not available",
      );
    }

    if (!template.supportedModes.includes(mode)) {
      throw new DomainValidationError(
        "ANALYSIS_TEMPLATE_MODE_UNSUPPORTED",
        "Selected analysis template does not support the requested analysis mode",
      );
    }

    return { code: template.code, version: template.version };
  }

  resolveStored(
    selection: AnalysisTemplateSelection,
    mode: AnalysisMode,
  ): ResolvedAnalysisTemplate {
    const template = this.catalog.getStored(selection);
    if (!template) {
      throw new ConfigurationError(
        `Stored analysis template ${selection.code}@${selection.version} is not registered`,
      );
    }

    if (!template.supportedModes.includes(mode)) {
      throw new ConfigurationError(
        `Stored analysis template ${selection.code}@${selection.version} does not support persisted mode ${mode}`,
      );
    }

    return template;
  }
}
