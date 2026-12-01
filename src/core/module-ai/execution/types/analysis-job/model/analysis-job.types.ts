export type AnalysisExecutionJobStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "expired"
  | "cancelled";

export type AnalysisExecutionJobFailure = Readonly<{
  code: string;
  message: string;
  retryable: boolean;
  category?: string | null;
  httpStatus?: number | null;
  metadata?: Readonly<Record<string, string | number | boolean | null>>;
}>;

export type AnalysisExecutionJobRecord = Readonly<{
  jobId: string;
  sessionId: string;
  status: AnalysisExecutionJobStatus;
  attempts: number;
  maxAttempts: number;
  runAfter: string;
  lockedBy: string | null;
  lockedAt: string | null;
  heartbeatAt: string | null;
  leaseExpiresAt: string | null;
  lastError: AnalysisExecutionJobFailure | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}>;

export type AnalysisJobQueueDepth = Readonly<{
  queued: number;
  running: number;
}>;

export type AnalysisTerminalJobStatus = "failed" | "expired";

export type AnalysisActiveJobRecord = Readonly<{
  jobId: string;
  sessionId: string;
  jobStatus: Extract<AnalysisExecutionJobStatus, "queued" | "running">;
  sessionStatus: "created" | "running";
  stage: string;
  mode: string;
  taskTitle: string;
  runAfter: string;
  lockedAt: string | null;
  heartbeatAt: string | null;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
}>;

export type AnalysisActiveJobsSummary = Readonly<{
  running: readonly AnalysisActiveJobRecord[];
  queued: readonly AnalysisActiveJobRecord[];
}>;
