export type AnalysisTrackerTaskDraft = Readonly<{
  sessionId: string;
  scopeId: string;
  sourceIssueKey: string;
  summary: string;
  description: string;
}>;

export type AnalysisTrackerTaskTmsPlanLink = Readonly<{
  projectId: string;
  testPlanId: string;
  testSuiteId: string | null;
  iterationId: string | null;
  executionStatus: string;
  url: string;
}>;
