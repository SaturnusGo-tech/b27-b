export type AnalysisAgentBrowserPoint = Readonly<{
  x: number;
  y: number;
}>;

export type AnalysisAgentBrowserRect = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export type AnalysisAgentBrowserSession = {
  browser: import("playwright").Browser | null;
  context: import("playwright").BrowserContext | null;
  page: import("playwright").Page | null;
  currentAction: string | null;
  currentUrl: string | null;
  currentTaskKey: string | null;
  cursor: AnalysisAgentBrowserPoint | null;
  focus: AnalysisAgentBrowserRect | null;
  isBusy: boolean;
};

/**
 * Read-only view for the visual-trace streamer. The streamer must not mutate the
 * tracked application DOM; cursor/focus/action are reported as metadata and are
 * painted by the frontend overlay on top of the streamed pixels.
 */
export type AnalysisAgentBrowserSessionState = Readonly<{
  page: import("playwright").Page;
  currentAction: string | null;
  currentUrl: string | null;
  currentTaskKey: string | null;
  cursor: AnalysisAgentBrowserPoint | null;
  focus: AnalysisAgentBrowserRect | null;
}>;
