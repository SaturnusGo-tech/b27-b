export type VisualTraceBrowserState =
  | "starting"
  | "live"
  | "finalizing"
  | "completed"
  | "failed"
  | "closed"
  | "error";

export type VisualTracePoint = Readonly<{
  x: number;
  y: number;
}>;

export type VisualTraceRect = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export type AnalysisVisualTraceFrameMetadata = Readonly<{
  protocolVersion: 1;
  type: "frame";
  sessionId: string;
  sequence: number;
  source: "cdp_screencast" | "screenshot_fallback";
  mime: "image/jpeg" | "image/png";
  width: number;
  height: number;
  deviceScaleFactor: number;
  pageScaleFactor: number;
  scrollOffsetX: number;
  scrollOffsetY: number;
  browserState: VisualTraceBrowserState;
  action: string | null;
  taskKey: string | null;
  url: string | null;
  title: string | null;
  cursor: VisualTracePoint | null;
  focus: VisualTraceRect | null;
  capturedAt: string;
  sentAtEpochMs: number;
}>;

export type AnalysisVisualTraceStreamToken = Readonly<{
  sessionId: string;
  streamPath: string;
  expiresAt: string;
}>;

export type AnalysisVisualTraceStreamRuntimeMetadata = Readonly<{
  running: boolean;
  browserState: VisualTraceBrowserState;
  action: string | null;
  taskKey: string | null;
  url: string | null;
  title: string | null;
  cursor: VisualTracePoint | null;
  focus: VisualTraceRect | null;
  width: number;
  height: number;
  deviceScaleFactor: number;
}>;

export type AnalysisVisualTraceStreamTarget = Readonly<{
  page: import("playwright").Page;
}>;
