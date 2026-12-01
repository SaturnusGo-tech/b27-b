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
import { AnalysisVisualTraceServiceFlow12Base } from "../flow-12/analysis-visual-trace-flow-12.base";

export abstract class AnalysisVisualTraceServiceFlow13Base extends AnalysisVisualTraceServiceFlow12Base {
  protected async capture(
      runtime: AnalysisVisualTraceRuntime,
      options: VisualTraceCaptureOptions = {},
    ): Promise<void> {
      const page = runtime.page;
      if (!page || page.isClosed()) return;
  
      const fingerprint = this.captureFingerprint(runtime);
      if (
        !options.force &&
        runtime.frame &&
        runtime.lastCaptureFingerprint === fingerprint
      ) {
        return;
      }
  
      // A screenshot can transiently time out (heavy Tracker SPA, agent mid-action
      // on the shared page, fonts loading). That must NEVER kill the stream — skip
      // this frame and let the next tick retry. Replay keeps animations disabled
      // for stable synthetic frames; live attached mode allows animations so the
      // streamed Playwright page shows real cursor/scroll/highlight motion.
      let body: Buffer;
      try {
        body = await page.screenshot({
          type: "jpeg",
          quality: this.config.visualTrace.streamJpegQuality,
          timeout: this.config.visualTrace.screenshotTimeoutMs,
          animations: options.live ? "allow" : "disabled",
        });
      } catch {
        return;
      }
  
      const version = runtime.snapshot.frameVersion + 1;
      const updatedAt = new Date().toISOString();
      runtime.frame = { body, mime: "image/jpeg", updatedAt, version };
      runtime.lastCaptureFingerprint = fingerprint;
      if (runtime.mode === "attached" || runtime.snapshot.currentUrl) {
        runtime.hasRealFrame = true;
      }
      this.updateSnapshot(runtime, {
        frameVersion: version,
        frameUpdatedAt: updatedAt,
        frameUrl: this.frameUrl(runtime.snapshot.sessionId, version),
      });
    }
}
