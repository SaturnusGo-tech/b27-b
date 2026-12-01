export type TmsReadinessBlocker = Readonly<{
  code: string;
  message: string;
}>;

export type TmsPublicationReadiness = Readonly<{
  ready: boolean;
  blockers: readonly TmsReadinessBlocker[];
}>;

export type TmsPublicationStatus = "created" | "skipped" | "failed";

export type TmsPlanPublicationStatus = "created" | "skipped" | "failed";

export type TmsPlanExecutionStatus = "not_requested" | "created" | "failed";

export type TmsPlanPublicationReceipt = Readonly<{
  status: TmsPlanPublicationStatus;
  requested: boolean;
  testSuiteId: string | null;
  testPlanId: string | null;
  testPlanUrl: string | null;
  iterationId: string | null;
  linkedTrackerTasksCount: number;
  executionStatus: TmsPlanExecutionStatus;
  suiteTitle: string | null;
  planTitle: string | null;
  suiteExpression: string | null;
  errorCode: string | null;
  safeMessage: string | null;
  completedAt: string;
}>;

export type TmsPublicationReceipt = Readonly<{
  status: TmsPublicationStatus;
  requested: boolean;
  projectId: string;
  workspace: string | null;
  testCasesPath: string;
  externalBatchId: string | null;
  createdCount: number;
  createdTestCaseIds: readonly string[];
  planPublication: TmsPlanPublicationReceipt | null;
  errorCode: string | null;
  safeMessage: string | null;
  publishedAt: string;
}>;
