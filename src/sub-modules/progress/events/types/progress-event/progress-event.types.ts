import type { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";

export type ProgressEventType =
  | "session_created"
  | "stage_started"
  | "stage_completed"
  | "analysis_scope_planned"
  | "analysis_scope_started"
  | "analysis_scope_completed"
  | "agent_run_started"
  | "agent_step_started"
  | "agent_step_completed"
  | "agent_step_failed"
  | "agent_run_completed"
  | "agent_run_failed"
  | "source_read_started"
  | "source_read_completed"
  | "source_read_failed"
  | "warning"
  | "analysis_completed"
  | "session_completed"
  | "session_failed"
  | "session_cancelled";

export type ProgressEventStatus = "info" | "started" | "completed" | "warning" | "failed" | "cancelled";
export type ProgressPayloadValue =
  | string
  | number
  | boolean
  | null
  | ProgressPayloadArray
  | ProgressPayloadObject;
export interface ProgressPayloadArray extends ReadonlyArray<ProgressPayloadValue> {}
export interface ProgressPayloadObject {
  readonly [key: string]: ProgressPayloadValue;
}
export type ProgressPayload = Readonly<Record<string, ProgressPayloadValue>>;

export type ProgressFailureContext = Readonly<{
  code: string;
  message: string;
  retryable?: boolean;
  category?: string | null;
  httpStatus?: number | null;
  metadata?: ProgressPayload;
}>;

export type AnalysisScopeProgressPayload = Readonly<{
  scopeId: string;
  scopeIndex: number;
  scopesTotal: number;
  trackerKey: string;
  trackerReference: string;
  trackerTitle?: string | null;
  documentationCount: number;
}>;

export type ProgressEventDraft = Readonly<{
  eventType: ProgressEventType;
  stage: AnalysisStage;
  status: ProgressEventStatus;
  message: string;
  payload?: ProgressPayload;
}>;

export type ProgressEvent = Readonly<{
  sessionId: string;
  sequence: number;
  timestamp: string;
  eventType: ProgressEventType;
  stage: AnalysisStage;
  status: ProgressEventStatus;
  message: string;
  payload: ProgressPayload | null;
}>;
