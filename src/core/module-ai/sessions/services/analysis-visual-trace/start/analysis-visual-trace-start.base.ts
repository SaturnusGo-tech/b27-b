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
import { AnalysisVisualTraceServiceSnapshotBase } from "../snapshot/analysis-visual-trace-snapshot.base";

export abstract class AnalysisVisualTraceServiceStartBase extends AnalysisVisualTraceServiceSnapshotBase {
  getStreamRuntimeMetadata(
      sessionId: string,
    ): AnalysisVisualTraceStreamRuntimeMetadata {
      const snapshot = this.getSnapshot(sessionId);
      const live = this.agentBrowser.getState(sessionId);
      const browserState = this.streamBrowserState(snapshot);
  
      return {
        running: snapshot.running,
        browserState,
        action: snapshot.currentAction ?? live?.currentAction ?? null,
        taskKey: snapshot.currentTaskKey ?? live?.currentTaskKey ?? null,
        url: live?.currentUrl ?? snapshot.currentUrl,
        title: snapshot.currentTitle,
        cursor: live?.cursor ?? null,
        focus: live?.focus ?? null,
        width: this.config.visualTrace.streamMaxWidth,
        height: this.config.visualTrace.streamMaxHeight,
        deviceScaleFactor: this.config.visualTrace.deviceScaleFactor,
      };
    }
  async onApplicationShutdown(): Promise<void> {
      await Promise.all(
        [...this.sessions.values()].map((runtime) => this.closeRuntime(runtime, true)),
      );
    }
  protected createRuntime(sessionId: string): AnalysisVisualTraceRuntime {
      return {
        mode: "replay",
        browser: null,
        context: null,
        page: null,
        timer: null,
        frame: null,
        lastOpenedUrl: null,
        isPolling: false,
        hasRealFrame: false,
        lastCaptureFingerprint: null,
        lastTerminalScanSequence: 0,
        lastNavigatedAt: null,
        snapshot: this.idleSnapshot(sessionId),
      };
    }
}
