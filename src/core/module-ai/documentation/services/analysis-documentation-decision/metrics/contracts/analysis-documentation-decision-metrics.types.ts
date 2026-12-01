export type DocumentationDecisionMetrics = Readonly<{
  trackerTasksCount: number;
  childTasksCount: number;
  commentsCount: number;
  imageAttachmentsCount: number;
  documentationBindingsCount: number;
  evidenceSegmentsCount: number;
  sourceTextChars: number;
  reviewFindingsCount: number;
  reviewQuestionsCount: number;
  testCasesCount: number;
  positiveTestCasesCount: number;
  negativeOrBoundaryTestCasesCount: number;
  domainKeywordMatches: number;
  testabilityKeywordMatches: number;
  technicalOnlyKeywordMatches: number;
  explicitNonProductMatches: number;
}>;

