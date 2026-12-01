import type { ReviewSeverity } from "../requirements-review/requirements-review.types";

export type RequirementsReviewQaFocusOwnerHint =
  | "pm"
  | "analyst"
  | "design"
  | "backend"
  | "mobile"
  | "qa"
  | "unknown";

export type RequirementsReviewQaFocusSourceItem = Readonly<{
  id: string;
  section:
    | "risks"
    | "ambiguities"
    | "contradictions"
    | "gaps"
    | "dependencies"
    | "nonTestableAreas"
    | "criticalChecks"
    | "questions";
  severity: ReviewSeverity | "medium";
  title: string;
  description: string;
  impact?: string;
  action?: string;
  evidence: readonly RequirementsReviewQaFocusEvidenceInput[];
}>;

export type RequirementsReviewQaFocusEvidenceInput = Readonly<{
  evidenceId: string;
  sourceId: string;
  label: string;
  quote?: string;
  url?: string;
}>;

export type RequirementsReviewQaFocusInput = Readonly<{
  language: "ru" | "en";
  reviewId: string;
  findings: readonly RequirementsReviewQaFocusSourceItem[];
  questions: readonly RequirementsReviewQaFocusSourceItem[];
}>;

export type RequirementsReviewQaStartHereItem = Readonly<{
  title: string;
  whyFirst: string;
  concreteAction: string;
  linkedFindingIds: readonly string[];
  linkedQuestionIds: readonly string[];
  evidenceIds: readonly string[];
}>;

export type RequirementsReviewQaTestDesignFocusItem = Readonly<{
  area: string;
  scenariosToCover: readonly string[];
  riskIfSkipped: string;
  linkedFindingIds: readonly string[];
  linkedQuestionIds: readonly string[];
  evidenceIds: readonly string[];
}>;

export type RequirementsReviewQaClarificationBlockerItem = Readonly<{
  question: string;
  blockedTestingDecision: string;
  ownerHint: RequirementsReviewQaFocusOwnerHint;
  linkedFindingIds: readonly string[];
  linkedQuestionIds: readonly string[];
  evidenceIds: readonly string[];
}>;

export type RequirementsReviewQaReleaseRiskFocusItem = Readonly<{
  risk: string;
  releaseImpact: string;
  mitigationBeforeTesting: string;
  linkedFindingIds: readonly string[];
  linkedQuestionIds: readonly string[];
  evidenceIds: readonly string[];
}>;

export type RequirementsReviewQaFocusLlmOutput = Readonly<{
  summary: string;
  qaStartHere: readonly RequirementsReviewQaStartHereItem[];
  testDesignFocus: readonly RequirementsReviewQaTestDesignFocusItem[];
  clarificationBlockers: readonly RequirementsReviewQaClarificationBlockerItem[];
  releaseRiskFocus: readonly RequirementsReviewQaReleaseRiskFocusItem[];
}>;
