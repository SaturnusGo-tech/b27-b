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
import { AnalysisVisualTraceStreamServiceSubscriptionBase } from "../subscription/analysis-visual-trace-stream-subscription.base";

export abstract class AnalysisVisualTraceStreamServiceSourceBase extends AnalysisVisualTraceStreamServiceSubscriptionBase {
  protected startScreenshotFallback(
      runtime: VisualTraceStreamRuntime,
      page: Page,
    ): void {
      runtime.source = "screenshot_fallback";
      runtime.page = page;
  
      const intervalMs = Math.max(1000 / this.config.visualTrace.streamFps, 120);
      const capture = async (): Promise<void> => {
        if (runtime.clients.size === 0) return;
        if (page.isClosed()) {
          await this.stopRuntime(runtime, "fallback_page_closed");
          return;
        }
  
        const runtimeMetadata = this.traces.getStreamRuntimeMetadata(runtime.sessionId);
        if (!runtimeMetadata.running) {
          await this.stopRuntime(runtime, "trace_stopped");
          return;
        }
  
        try {
          const body = await page.screenshot({
            type: "jpeg",
            quality: this.config.visualTrace.streamJpegQuality,
            animations: "allow",
            timeout: this.config.visualTrace.screenshotTimeoutMs,
          });
          const metadata = this.buildFrameMetadata(runtime, runtimeMetadata, {
            source: "screenshot_fallback",
            mime: "image/jpeg",
            width: runtimeMetadata.width,
            height: runtimeMetadata.height,
            pageScaleFactor: 1,
            scrollOffsetX: 0,
            scrollOffsetY: 0,
          });
          this.broadcast(runtime, metadata, body);
        } catch (error) {
          this.logger.warn("Analysis visual trace screenshot fallback frame skipped", {
            module: "core/module-ai/sessions",
            operation: "visual_trace_fallback_frame_skipped",
            sessionId: runtime.sessionId,
            errorMessage: this.safeErrorMessage(error),
          });
        }
      };
  
      runtime.screenshotTimer = setInterval(() => {
        void capture();
      }, intervalMs);
      runtime.screenshotTimer.unref?.();
      void capture();
    }
}
