import type { ProgressEvent } from "../../../../../sub-modules/progress/events/types/progress-event/progress-event.types";

export type AnalysisVisualTraceState =
  | "disabled"
  | "idle"
  | "starting"
  | "running"
  | "finishing"
  | "stopped"
  | "error";

export type AnalysisVisualTraceTargetKind =
  | "tracker"
  | "tracker_attachment"
  | "documentation"
  | "wiki"
  | "tms"
  | "figma"
  | "miro"
  | "vlm"
  | "mcp"
  | "agent";

export type AnalysisVisualTraceTarget = Readonly<{
  kind: AnalysisVisualTraceTargetKind;
  url: string | null;
  action: string;
  taskKey: string | null;
  sourceId: string | null;
  sequence: number;
  needsTrackerApiAuth: boolean;
}>;

export type AnalysisVisualTraceSnapshot = Readonly<{
  enabled: boolean;
  available: boolean;
  sessionId: string;
  state: AnalysisVisualTraceState;
  running: boolean;
  sequence: number;
  currentUrl: string | null;
  currentTitle: string | null;
  currentAction: string | null;
  currentTaskKey: string | null;
  frameVersion: number;
  frameUpdatedAt: string | null;
  frameUrl: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  updatedAt: string;
}>;

export type AnalysisVisualTraceFrame = Readonly<{
  body: Buffer;
  mime: "image/jpeg" | "image/png";
  updatedAt: string;
  version: number;
}>;

export type AnalysisVisualTraceMode = "attached" | "replay" | "waiting";

export type AnalysisVisualTraceRuntime = {
  mode: AnalysisVisualTraceMode;
  browser: import("playwright").Browser | null;
  context: import("playwright").BrowserContext | null;
  page: import("playwright").Page | null;
  timer: NodeJS.Timeout | null;
  frame: AnalysisVisualTraceFrame | null;
  snapshot: AnalysisVisualTraceSnapshot;
  lastOpenedUrl: string | null;
  isPolling: boolean;
  hasRealFrame: boolean;
  lastCaptureFingerprint: string | null;
  // Separate cursor for terminal-event detection while attached to the agent's
  // live browser. Attached mode streams frames and does not consume replay
  // events, but it still must notice session_completed/session_failed so the
  // Playwright window can be terminated when analysis is ready.
  lastTerminalScanSequence: number;
  // epoch ms (Date.now()) of the last SUCCESSFUL real navigation for a distinct
  // URL, stamped after the render-settle so the dwell measures visible time.
  // null = no nav yet (dwell not armed), so the first task appears promptly.
  lastNavigatedAt: number | null;
};

export type AnalysisVisualTraceProgressEvent = ProgressEvent;
