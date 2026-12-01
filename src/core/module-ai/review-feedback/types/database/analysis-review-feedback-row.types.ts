export type AnalysisReviewFeedbackRow = Readonly<{
  session_id: string;
  scope_id: string;
  item_id: string;
  item_kind: "finding" | "question";
  section_key: string | null;
  vote: "positive" | "negative";
  reason_codes: string;
  comment: string;
  item_title: string;
  item_excerpt: string;
  created_at: string;
  updated_at: string;
}>;
