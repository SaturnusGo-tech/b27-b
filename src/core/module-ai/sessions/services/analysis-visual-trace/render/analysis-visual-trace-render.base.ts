import { Injectable, OnApplicationShutdown } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { ProgressEventsRepository } from "../../../../../../sub-modules/progress/events/repositories/progress-events/progress-events.repository";
import type {
  AnalysisVisualTraceFrame,
  AnalysisVisualTraceProgressEvent,
  AnalysisVisualTraceRuntime,
  AnalysisVisualTraceSnapshot,
  AnalysisVisualTraceTarget,
} from "../../../types/analysis-visual-trace/analysis-visual-trace.types";
import { AnalysisAgentBrowserSessionService } from "../../analysis-agent-browser-session/analysis-agent-browser-session.service";
import { AnalysisBrowserLauncherService } from "../../analysis-browser-launcher/analysis-browser-launcher.service";
import { AnalysisVisualTraceTargetResolverService } from "../../analysis-visual-trace-target-resolver/analysis-visual-trace-target-resolver.service";
import type {
  AnalysisVisualTraceStreamRuntimeMetadata,
  AnalysisVisualTraceStreamTarget,
} from "../../analysis-visual-trace-stream/contracts/analysis-visual-trace-stream.types";

type VisualTraceOverlayInput = Readonly<{
  action: string;
  taskKey: string | null;
  sequence: number;
}>;

type VisualTraceCaptureOptions = Readonly<{
  force?: boolean;
  live?: boolean;
}>;
import { AnalysisVisualTraceServiceCaptureBase } from "../capture/analysis-visual-trace-capture.base";

export abstract class AnalysisVisualTraceServiceRenderBase extends AnalysisVisualTraceServiceCaptureBase {
  /**
     * True when the agent drives its own browser from the SAME persistent profile
     * the streamer would otherwise launch. In that case only ONE persistent
     * context may exist (Chromium SingletonLock), so the streamer attaches to the
     * agent's browser instead of launching a second one.
     */
    protected sharesAgentProfile(): boolean {
      return (
        this.config.analysisAgent.browserActionsEnabled &&
        Boolean(this.config.visualTrace.chromiumUserDataDir)
      );
    }
  /**
     * Terminal analysis events. Mirrors progress-stream.service.ts isTerminal —
     * keep the two in sync. Terminal targets bypass the per-page dwell so the
     * visual narrative reaches completion promptly.
     */
    protected isTerminalEvent(event: AnalysisVisualTraceProgressEvent): boolean {
      return (
        event.eventType === "session_completed" ||
        event.eventType === "session_failed" ||
        event.eventType === "session_cancelled"
      );
    }
}
