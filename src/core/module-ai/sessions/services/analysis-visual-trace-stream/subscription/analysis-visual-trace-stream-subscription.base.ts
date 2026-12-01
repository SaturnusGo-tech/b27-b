import { Injectable, OnApplicationBootstrap, OnApplicationShutdown } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { randomBytes } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import type { Socket } from "node:net";
import type { CDPSession, Page } from "playwright";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisVisualTraceService } from "../../analysis-visual-trace/analysis-visual-trace.service";
import type {
  AnalysisVisualTraceFrameMetadata,
  AnalysisVisualTraceStreamToken,
  AnalysisVisualTraceStreamRuntimeMetadata,
} from "../contracts/analysis-visual-trace-stream.types";
import { MinimalWebSocketConnection, writeHttpUpgradeError } from "../connection/minimal-websocket-connection.server";
import { encodeAnalysisVisualTraceFrame } from "../codec/visual-trace-frame-codec.server";

type StreamTokenRecord = Readonly<{
  sessionId: string;
  userId: string;
  expiresAtEpochMs: number;
}>;

type CdpScreencastFrameEvent = Readonly<{
  data: string;
  metadata?: Readonly<{
    deviceWidth?: number;
    deviceHeight?: number;
    pageScaleFactor?: number;
    scrollOffsetX?: number;
    scrollOffsetY?: number;
    timestamp?: number;
  }>;
  sessionId: number;
}>;

type VisualTraceStreamRuntime = {
  sessionId: string;
  clients: Map<string, MinimalWebSocketConnection>;
  cdp: CDPSession | null;
  page: Page | null;
  retryTimer: NodeJS.Timeout | null;
  cdpFirstFrameTimer: NodeJS.Timeout | null;
  screenshotTimer: NodeJS.Timeout | null;
  source: "waiting" | "cdp_screencast" | "screenshot_fallback";
  isStarting: boolean;
  sequence: number;
};

const STREAM_ROUTE = /^\/api\/analysis\/sessions\/([0-9a-fA-F-]{36})\/visual-trace\/stream$/;
import { AnalysisVisualTraceStreamServiceTokensBase } from "../tokens/analysis-visual-trace-stream-tokens.base";

export abstract class AnalysisVisualTraceStreamServiceSubscriptionBase extends AnalysisVisualTraceStreamServiceTokensBase {
  protected async ensureSource(runtime: VisualTraceStreamRuntime): Promise<void> {
      if (runtime.isStarting) return;
      if (runtime.clients.size === 0) return;
      if (runtime.cdp || runtime.screenshotTimer) return;
  
      const metadata = this.traces.getStreamRuntimeMetadata(runtime.sessionId);
      if (!metadata.running) {
        await this.stopRuntime(runtime, "trace_not_running");
        return;
      }
  
      const target = this.traces.getStreamTarget(runtime.sessionId);
      if (!target || target.page.isClosed()) {
        this.scheduleSourceRetry(runtime);
        return;
      }
  
      runtime.isStarting = true;
      runtime.page = target.page;
  
      try {
        await this.startCdpScreencast(runtime, target.page);
        runtime.source = "cdp_screencast";
      } catch (error) {
        const cdp = runtime.cdp as CDPSession | null;
        if (cdp) await cdp.detach().catch(() => undefined);
        runtime.cdp = null;
  
        this.logger.warn("Analysis visual trace CDP screencast failed; falling back to screenshots", {
          module: "core/module-ai/sessions",
          operation: "visual_trace_cdp_start_failed",
          sessionId: runtime.sessionId,
          errorMessage: this.safeErrorMessage(error),
        });
  
        if (this.config.visualTrace.screenshotFallbackEnabled) {
          this.startScreenshotFallback(runtime, target.page);
        } else {
          this.scheduleSourceRetry(runtime);
        }
      } finally {
        runtime.isStarting = false;
      }
    }
  protected async startCdpScreencast(
      runtime: VisualTraceStreamRuntime,
      page: Page,
    ): Promise<void> {
      const cdp = await page.context().newCDPSession(page);
      runtime.cdp = cdp;
  
      cdp.on("Page.screencastFrame", (event) => {
        void this.handleCdpFrame(runtime, event as CdpScreencastFrameEvent);
      });
  
      page.once("close", () => {
        void this.stopRuntime(runtime, "page_closed");
      });
  
      await cdp.send("Page.startScreencast", {
        format: "jpeg",
        quality: this.config.visualTrace.streamJpegQuality,
        maxWidth: this.config.visualTrace.streamMaxWidth,
        maxHeight: this.config.visualTrace.streamMaxHeight,
        everyNthFrame: 1,
      });
  
      runtime.cdpFirstFrameTimer = setTimeout(() => {
        void this.fallbackFromSilentCdp(runtime);
      }, Math.max(2_000, this.config.visualTrace.renderSettleMs + 1_000));
      runtime.cdpFirstFrameTimer.unref?.();
  
      this.logger.info("Analysis visual trace CDP screencast started", {
        module: "core/module-ai/sessions",
        operation: "visual_trace_cdp_started",
        sessionId: runtime.sessionId,
        maxWidth: this.config.visualTrace.streamMaxWidth,
        maxHeight: this.config.visualTrace.streamMaxHeight,
        fps: this.config.visualTrace.streamFps,
        quality: this.config.visualTrace.streamJpegQuality,
      });
    }
}
