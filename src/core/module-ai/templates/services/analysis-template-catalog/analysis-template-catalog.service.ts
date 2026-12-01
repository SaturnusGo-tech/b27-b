import { Injectable } from "@nestjs/common";

import { ANALYSIS_TEMPLATE_DEFINITIONS } from "../../constants/analysis-template-catalog/analysis-template-catalog.constants";
import { ConfigurationError } from "../../../../../shared/errors/exceptions/configuration/configuration.error";
import type {
  AnalysisTemplateCatalogItem,
  AnalysisTemplateDefinition,
  AnalysisTemplateSelection,
} from "../../types/analysis-template/analysis-template.types";
import { DEFAULT_ANALYSIS_TEMPLATE_CODE } from "../../constants/analysis-template-code/analysis-template-code.constants";
import type { AnalysisTemplateCode } from "../../types/analysis-template-code/analysis-template-code";

@Injectable()
export class AnalysisTemplateCatalogService {
  listPublic(): readonly AnalysisTemplateCatalogItem[] {
    return ANALYSIS_TEMPLATE_DEFINITIONS.filter((definition) => definition.isSelectable).map((definition) =>
      this.toCatalogItem(definition),
    );
  }

  getCurrent(code: AnalysisTemplateCode): AnalysisTemplateDefinition | null {
    return (
      ANALYSIS_TEMPLATE_DEFINITIONS.find(
        (definition) => definition.code === code && definition.isSelectable,
      ) ?? null
    );
  }

  getDefault(): AnalysisTemplateDefinition {
    const definition = this.getCurrent(DEFAULT_ANALYSIS_TEMPLATE_CODE);
    if (!definition || !definition.isDefault) {
      throw new ConfigurationError("Default analysis template is not configured");
    }
    return definition;
  }

  getStored(selection: AnalysisTemplateSelection): AnalysisTemplateDefinition | null {
    return (
      ANALYSIS_TEMPLATE_DEFINITIONS.find(
        (definition) =>
          definition.code === selection.code &&
          definition.version === selection.version,
      ) ?? null
    );
  }

  private toCatalogItem(
    definition: AnalysisTemplateDefinition,
  ): AnalysisTemplateCatalogItem {
    return {
      code: definition.code,
      version: definition.version,
      title: definition.title,
      description: definition.description,
      isDefault: definition.isDefault,
      supportedModes: definition.supportedModes,
    };
  }
}
