export type AnalysisReviewFeedbackVote = "positive" | "negative";

export type AnalysisReviewFeedbackItemKind = "finding" | "question";

export type UpsertAnalysisReviewItemFeedbackInput = Readonly<{
  sessionId: string;
  userId: string;
  scopeId: string;
  itemId: string;
  itemKind: AnalysisReviewFeedbackItemKind;
  sectionKey: string | null;
  vote: AnalysisReviewFeedbackVote;
  reasonCodes: readonly string[];
  comment: string;
  itemTitle: string;
  itemExcerpt: string;
}>;

export type AnalysisReviewItemFeedback = Readonly<{
  sessionId: string;
  scopeId: string;
  itemId: string;
  itemKind: AnalysisReviewFeedbackItemKind;
  sectionKey: string | null;
  vote: AnalysisReviewFeedbackVote;
  reasonCodes: readonly string[];
  comment: string;
  itemTitle: string;
  itemExcerpt: string;
  createdAt: string;
  updatedAt: string;
}>;

export type AnalysisReviewFeedbackCollection = Readonly<{
  sessionId: string;
  items: readonly AnalysisReviewItemFeedback[];
}>;
