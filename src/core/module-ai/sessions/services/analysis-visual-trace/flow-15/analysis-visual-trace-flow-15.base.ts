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
import { AnalysisVisualTraceServiceFlow14Base } from "../flow-14/analysis-visual-trace-flow-14.base";

export abstract class AnalysisVisualTraceServiceFlow15Base extends AnalysisVisualTraceServiceFlow14Base {
  protected disabledSnapshot(sessionId: string): AnalysisVisualTraceSnapshot {
      return {
        ...this.idleSnapshot(sessionId),
        enabled: false,
        available: false,
        state: "disabled",
        errorCode: "VISUAL_TRACE_DISABLED",
        errorMessage: "Visual trace is disabled on backend",
      };
    }
  protected idleSnapshot(sessionId: string): AnalysisVisualTraceSnapshot {
      const now = new Date().toISOString();
  
      return {
        enabled: this.config.visualTrace.enabled,
        available: this.config.visualTrace.enabled,
        sessionId,
        state: this.config.visualTrace.enabled ? "idle" : "disabled",
        running: false,
        sequence: 0,
        currentUrl: null,
        currentTitle: null,
        currentAction: null,
        currentTaskKey: null,
        frameVersion: 0,
        frameUpdatedAt: null,
        frameUrl: null,
        errorCode: null,
        errorMessage: null,
        updatedAt: now,
      };
    }
  protected updateSnapshot(
      runtime: AnalysisVisualTraceRuntime,
      patch: Partial<AnalysisVisualTraceSnapshot>,
    ): void {
      runtime.snapshot = {
        ...runtime.snapshot,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
    }
  protected frameUrl(sessionId: string, version: number): string {
      return `/api/analysis/sessions/${encodeURIComponent(sessionId)}/visual-trace/frame?version=${version}`;
    }
}
