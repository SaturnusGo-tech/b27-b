import type {
  SourceContext,
  SourceContextIndex,
  SourceContextWarning,
} from "../source-context/model/source-context.types";

export type AnalysisScopeContextSnapshot = Readonly<{
  scopeId: string;
  scopeIndex: number;
  scopesTotal: number;
  trackerKey: string;
  trackerReference: string;
  trackerTitle: string | null;
  documentationCount: number;
  context: SourceContext;
}>;

export type AnalysisContextCollection = Readonly<{
  scopes: readonly AnalysisScopeContextSnapshot[];
  sourceIndex: SourceContextIndex;
  warnings: readonly SourceContextWarning[];
  assembledAt: string;
}>;
