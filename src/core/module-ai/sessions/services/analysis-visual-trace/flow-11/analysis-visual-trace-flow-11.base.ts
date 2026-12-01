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
import { AnalysisVisualTraceServiceErrorsBase } from "../errors/analysis-visual-trace-errors.base";

export abstract class AnalysisVisualTraceServiceFlow11Base extends AnalysisVisualTraceServiceErrorsBase {
  protected async renderIdlePage(runtime: AnalysisVisualTraceRuntime): Promise<void> {
      if (!runtime.page) return;
  
      // With a logged-in profile, land on the real Tracker home so the very first
      // frame proves the browser is authenticated instead of showing a synthetic
      // placeholder. Fall back to the placeholder only when no profile is set.
      if (this.config.visualTrace.chromiumUserDataDir) {
        const homeUrl = this.config.visualTrace.trackerWebBaseUrl;
        try {
          await runtime.page.goto(homeUrl, {
            waitUntil: "domcontentloaded",
            timeout: this.config.visualTrace.navigationTimeoutMs,
          });
          runtime.lastOpenedUrl = homeUrl;
          this.updateSnapshot(runtime, {
            currentUrl: homeUrl,
            currentTitle: await this.safeTitle(runtime.page),
          });
          return;
        } catch (error) {
          this.logger.warn("Analysis visual trace idle navigation failed", {
            module: "core/module-ai/sessions",
            operation: "visual_trace_idle_navigation",
            sessionId: runtime.snapshot.sessionId,
            errorMessage: this.safeErrorMessage(error),
          });
          // Fall through to the synthetic idle page.
        }
      }
  
      await runtime.page.setContent(
        this.traceHtml("SOVA Visual Trace", "Жду действия агента", {
          subtitle: "Окно покажет replay по реальным событиям анализа",
          details: ["Progress events", "Tracker", "Документация", "Agent steps"],
        }),
      );
      this.updateSnapshot(runtime, {
        currentUrl: null,
        currentTitle: "SOVA Visual Trace",
      });
    }
}
