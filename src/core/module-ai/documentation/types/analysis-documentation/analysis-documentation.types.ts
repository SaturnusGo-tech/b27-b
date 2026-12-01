import type { AnalysisScopePlan } from "../../../sessions/types/analysis-scope/analysis-scope.types";

export const ANALYSIS_WIKI_DOCUMENTATION_MODES = [
  "draft_only",
  "create_page",
  "update_existing",
] as const;

export type AnalysisWikiDocumentationMode =
  (typeof ANALYSIS_WIKI_DOCUMENTATION_MODES)[number];

export type AnalysisWikiDocumentationRequest = Readonly<{
  writeConsent: boolean;
  mode: AnalysisWikiDocumentationMode;
  targetRootSlug: string | null;
  parentPageSlug: string | null;
  pageSlug: string | null;
  title: string | null;
}>;

export const ANALYSIS_DOCUMENTATION_DECISION_STATUSES = [
  "product_documentation",
  "not_applicable",
  "needs_human_review",
] as const;

export type AnalysisDocumentationDecisionStatus =
  (typeof ANALYSIS_DOCUMENTATION_DECISION_STATUSES)[number];

export type AnalysisDocumentationDecisionConfidence = "low" | "medium" | "high";

export type AnalysisDocumentationDecisionSignal = Readonly<{
  code: string;
  label: string;
  score: number;
  details: Readonly<Record<string, string | number | boolean>>;
}>;

export type AnalysisDocumentationDecision = Readonly<{
  status: AnalysisDocumentationDecisionStatus;
  shouldCreateWikiPage: boolean;
  confidence: AnalysisDocumentationDecisionConfidence;
  reasonCode: string;
  safeMessage: string;
  signals: readonly AnalysisDocumentationDecisionSignal[];
}>;

export type AnalysisDocumentationSourceReference = Readonly<{
  sourceId: string;
  sourceType:
    | "epic"
    | "issue"
    | "comment"
    | "wiki"
    | "test_case"
    | "external_doc";
  title: string;
  href: string | null;
  summary: string;
}>;

export type AnalysisDocumentationDraftArtifact = Readonly<{
  format: "markdown";
  title: string;
  body: string;
  decision: AnalysisDocumentationDecision;
  sourceReferences: readonly AnalysisDocumentationSourceReference[];
  generatedAt: string;
}>;

export type AnalysisWikiPublicationStatus =
  | "not_requested"
  | "skipped"
  | "blocked_by_policy"
  | "created"
  | "updated"
  | "failed"
  | "conflict";

export type AnalysisWikiPublicationArtifact = Readonly<{
  status: AnalysisWikiPublicationStatus;
  mode: AnalysisWikiDocumentationMode;
  requested: boolean;
  pageSlug: string | null;
  url: string | null;
  errorCode: string | null;
  safeMessage: string | null;
  completedAt: string;
}>;

export type AnalysisDocumentationArtifact = Readonly<{
  draft: AnalysisDocumentationDraftArtifact;
  wikiPublication: AnalysisWikiPublicationArtifact;
}>;

export type AnalysisDocumentationDraftInput = Readonly<{
  sessionId: string;
  plan: AnalysisScopePlan;
  generatedAt: string;
}>;
