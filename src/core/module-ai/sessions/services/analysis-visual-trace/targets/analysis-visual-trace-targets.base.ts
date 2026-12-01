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
import { AnalysisVisualTraceServiceEventsBase } from "../events/analysis-visual-trace-events.base";

export abstract class AnalysisVisualTraceServiceTargetsBase extends AnalysisVisualTraceServiceEventsBase {
  protected terminalAction(event: AnalysisVisualTraceProgressEvent): string {
      if (event.eventType === "session_failed") {
        return `Анализ завершился ошибкой: ${event.message}`;
      }
      if (event.eventType === "session_cancelled") {
        return `Анализ отменён: ${event.message}`;
      }
      return `Анализ завершён: ${event.message}`;
    }
  protected closedTerminalAction(event: AnalysisVisualTraceProgressEvent): string {
      if (event.eventType === "session_failed") {
        return "Анализ завершился ошибкой, браузер закрыт";
      }
      if (event.eventType === "session_cancelled") {
        return "Анализ отменён, браузер закрыт";
      }
      return "Анализ завершён, браузер закрыт";
    }
  /**
     * True only for a genuine NEW navigation that is still inside the per-page
     * dwell window. Non-nav (url:null), same-URL repeats and the first-ever
     * navigation pass through immediately.
     */
    protected isDwellBlocked(
      runtime: AnalysisVisualTraceRuntime,
      target: AnalysisVisualTraceTarget,
    ): boolean {
      return (
        Boolean(target.url) &&
        target.url !== runtime.lastOpenedUrl &&
        runtime.lastNavigatedAt !== null &&
        Date.now() - runtime.lastNavigatedAt < this.config.visualTrace.minPageDwellMs
      );
    }
}
