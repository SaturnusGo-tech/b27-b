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
import { AnalysisVisualTraceStreamServiceSourceBase } from "../source/analysis-visual-trace-stream-source.base";

export abstract class AnalysisVisualTraceStreamServiceCdpBase extends AnalysisVisualTraceStreamServiceSourceBase {
  protected async handleCdpFrame(
      runtime: VisualTraceStreamRuntime,
      event: CdpScreencastFrameEvent,
    ): Promise<void> {
      const cdp = runtime.cdp;
  
      try {
        if (runtime.cdpFirstFrameTimer) {
          clearTimeout(runtime.cdpFirstFrameTimer);
          runtime.cdpFirstFrameTimer = null;
        }
  
        const runtimeMetadata = this.traces.getStreamRuntimeMetadata(runtime.sessionId);
        if (!runtimeMetadata.running) {
          await this.stopRuntime(runtime, "trace_stopped");
          return;
        }
  
        const body = Buffer.from(event.data, "base64");
        const metadata = this.buildFrameMetadata(runtime, runtimeMetadata, {
          source: "cdp_screencast",
          mime: "image/jpeg",
          width: Math.round(event.metadata?.deviceWidth ?? runtimeMetadata.width),
          height: Math.round(event.metadata?.deviceHeight ?? runtimeMetadata.height),
          pageScaleFactor: Number(event.metadata?.pageScaleFactor ?? 1),
          scrollOffsetX: Number(event.metadata?.scrollOffsetX ?? 0),
          scrollOffsetY: Number(event.metadata?.scrollOffsetY ?? 0),
        });
        this.broadcast(runtime, metadata, body);
      } finally {
        await cdp?.send("Page.screencastFrameAck", { sessionId: event.sessionId }).catch(() => undefined);
      }
    }
  protected async fallbackFromSilentCdp(runtime: VisualTraceStreamRuntime): Promise<void> {
      runtime.cdpFirstFrameTimer = null;
      if (!runtime.cdp || runtime.clients.size === 0) return;
  
      const page = runtime.page;
      if (!page || page.isClosed()) {
        await this.stopRuntime(runtime, "cdp_no_first_frame_page_closed");
        return;
      }
  
      this.logger.warn("Analysis visual trace CDP screencast produced no frames; switching to fallback", {
        module: "core/module-ai/sessions",
        operation: "visual_trace_cdp_no_frames_fallback",
        sessionId: runtime.sessionId,
      });
  
      const cdp = runtime.cdp;
      runtime.cdp = null;
      await cdp.send("Page.stopScreencast").catch(() => undefined);
      await cdp.detach().catch(() => undefined);
  
      if (this.config.visualTrace.screenshotFallbackEnabled) {
        this.startScreenshotFallback(runtime, page);
      } else {
        this.scheduleSourceRetry(runtime);
      }
    }
}
