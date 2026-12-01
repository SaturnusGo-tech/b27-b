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
import { AnalysisVisualTraceServicePollingBase } from "../polling/analysis-visual-trace-polling.base";

export abstract class AnalysisVisualTraceServiceCaptureBase extends AnalysisVisualTraceServicePollingBase {
  protected async applyTarget(
      runtime: AnalysisVisualTraceRuntime,
      target: AnalysisVisualTraceTarget,
    ): Promise<void> {
      const page = runtime.page;
      if (!page || page.isClosed()) return;
  
      // poll() is the sole owner of snapshot.sequence; applyTarget only updates
      // the human-facing action/taskKey here.
      this.updateSnapshot(runtime, {
        currentAction: target.action,
        currentTaskKey: target.taskKey,
      });
  
      if (target.url && target.url !== runtime.lastOpenedUrl) {
        try {
          await page.goto(target.url, {
            waitUntil: "domcontentloaded",
            timeout: this.config.visualTrace.navigationTimeoutMs,
          });
          runtime.lastOpenedUrl = target.url;
          // Let the Tracker SPA actually paint before the screenshot, so the
          // captured frame shows the rendered task instead of an empty shell.
          // Bounded best effort: a chatty SPA that never idles proceeds after
          // renderSettleMs.
          await this.settlePage(page);
          // Arm the dwell AFTER the settle so it measures visible-rendered time.
          runtime.lastNavigatedAt = Date.now();
          this.updateSnapshot(runtime, {
            currentUrl: target.url,
            currentTitle: await this.safeTitle(page),
          });
        } catch (error) {
          this.updateSnapshot(runtime, {
            errorCode: "VISUAL_TRACE_NAVIGATION_FAILED",
            errorMessage: this.safeErrorMessage(error),
          });
          // Keep the last good real page; only paint the placeholder if we have
          // never shown a real frame yet.
          if (!runtime.hasRealFrame) {
            await this.renderActionPage(runtime, target);
          }
        }
      } else if (!target.url) {
        // Agent event without a navigable URL. By default keep the current real
        // page and only refresh the overlay action text below. The legacy
        // synthetic placeholder stays available behind a config escape hatch.
        if (
          !this.config.visualTrace.keepRealPageOnAgentEvents &&
          !runtime.hasRealFrame
        ) {
          await this.renderActionPage(runtime, target);
        }
      }
  
      if (this.config.visualTrace.inPageOverlayEnabled) {
        await this.installOverlay(page, {
          action: target.action,
          taskKey: target.taskKey,
          sequence: target.sequence,
        });
      }
      await this.capture(runtime);
    }
}
