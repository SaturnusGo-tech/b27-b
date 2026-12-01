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
import { AnalysisVisualTraceServiceTargetsBase } from "../targets/analysis-visual-trace-targets.base";

export abstract class AnalysisVisualTraceServiceLifecycleBase extends AnalysisVisualTraceServiceTargetsBase {
  /**
     * Re-overlay and re-capture the CURRENT page while a navigation is held, so
     * the held frame visibly updates (page finishing its render) instead of
     * looking frozen. Skips redundant screenshots when the frame is still fresh,
     * and never throws into the poller if the page died.
     */
    protected async refreshCurrentPage(
      runtime: AnalysisVisualTraceRuntime,
    ): Promise<void> {
      const page = runtime.page;
      if (!page || page.isClosed()) return;
  
      const frameAgeMs = runtime.frame
        ? Date.now() - new Date(runtime.frame.updatedAt).getTime()
        : Infinity;
      if (frameAgeMs < this.config.visualTrace.minPageDwellMs / 2) return;
  
      try {
        if (this.config.visualTrace.inPageOverlayEnabled) {
          await this.installOverlay(page, {
            action:
              runtime.snapshot.currentAction ??
              runtime.snapshot.currentTitle ??
              "Загружаю страницу задачи",
            taskKey: runtime.snapshot.currentTaskKey,
            sequence: runtime.snapshot.sequence,
          });
        }
        await this.capture(runtime);
      } catch {
        // A transient screenshot/overlay failure during a hold must never crash
        // the poller; the next tick retries.
      }
    }
  /**
     * Bounded wait for the SPA to paint after navigation. Each leg is individually
     * capped by renderSettleMs and swallowed, so a never-idle page proceeds.
     */
    protected async settlePage(page: import("playwright").Page): Promise<void> {
      const cap = this.config.visualTrace.renderSettleMs;
      if (this.config.visualTrace.waitForNetworkIdle) {
        await page
          .waitForLoadState("networkidle", { timeout: cap })
          .catch(() => undefined);
      } else {
        await page
          .waitForTimeout(Math.min(cap, this.config.visualTrace.minPageDwellMs))
          .catch(() => undefined);
      }
    }
}
