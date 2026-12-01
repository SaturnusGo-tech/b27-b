import type { ResolvedAnalysisTemplate } from "../analysis-template/analysis-template.types";

export type AnalysisTemplateTopology = Readonly<{
  scopeId: string;
  scopeIndex: number;
  scopesTotal: number;
  includeChildTasks: boolean;
  trackerTaskCount: number;
  documentationCount: number;
  hasDocumentation: boolean;
  hasTrackerMisses: boolean;
  hasTrackerWarnings: boolean;
}>;

export type AnalysisTemplatePromptContext = Readonly<{
  template: ResolvedAnalysisTemplate;
  topology: AnalysisTemplateTopology;
  language: "ru" | "en";
}>;
