import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";
import type { AnalysisTemplateCode } from "../analysis-template-code/analysis-template-code";

export type AnalysisTemplateSelection = Readonly<{
  code: AnalysisTemplateCode;
  version: string;
}>;

export type AnalysisTemplateDefinition = Readonly<{
  code: AnalysisTemplateCode;
  version: string;
  title: string;
  description: string;
  isDefault: boolean;
  isSelectable: boolean;
  supportedModes: readonly AnalysisMode[];
  reviewInstructions: readonly string[];
  testCaseInstructions: readonly string[];
}>;

export type AnalysisTemplateCatalogItem = Readonly<{
  code: AnalysisTemplateCode;
  version: string;
  title: string;
  description: string;
  isDefault: boolean;
  supportedModes: readonly AnalysisMode[];
}>;

export type ResolvedAnalysisTemplate = AnalysisTemplateDefinition;

