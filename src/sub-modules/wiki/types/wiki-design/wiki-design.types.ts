import type { WikiPageDesignSummary } from "../wiki-api/wiki-api.types";

export type WikiDocumentationDesignProfileId =
  | "product_feature_review"
  | "risk_control_review"
  | "qa_coverage_review"
  | "human_review_required";

export type WikiDocumentationDesignInput = Readonly<{
  rootKey: string;
  title: string;
  markdownBody: string;
  decisionStatus: string;
  sourceReferencesCount: number;
  generatedAt: string;
}>;

export type WikiRenderedDocumentationPage = Readonly<{
  title: string;
  content: string;
  design: WikiPageDesignSummary;
}>;
