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
import { AnalysisVisualTraceStreamServiceFallbackBase } from "../fallback/analysis-visual-trace-stream-fallback.base";

export abstract class AnalysisVisualTraceStreamServiceMetadataBase extends AnalysisVisualTraceStreamServiceFallbackBase {
  protected scheduleSourceRetry(runtime: VisualTraceStreamRuntime): void {
      runtime.source = "waiting";
      if (runtime.retryTimer) return;
  
      runtime.retryTimer = setInterval(() => {
        const metadata = this.traces.getStreamRuntimeMetadata(runtime.sessionId);
        if (!metadata.running) {
          void this.stopRuntime(runtime, "trace_not_running_during_wait");
          return;
        }
        void this.ensureSource(runtime);
      }, 500);
      runtime.retryTimer.unref?.();
    }
  protected async stopRuntime(
      runtime: VisualTraceStreamRuntime,
      reason: string,
    ): Promise<void> {
      if (runtime.retryTimer) {
        clearInterval(runtime.retryTimer);
        runtime.retryTimer = null;
      }
  
      if (runtime.cdpFirstFrameTimer) {
        clearTimeout(runtime.cdpFirstFrameTimer);
        runtime.cdpFirstFrameTimer = null;
      }
  
      if (runtime.screenshotTimer) {
        clearInterval(runtime.screenshotTimer);
        runtime.screenshotTimer = null;
      }

      const heartbeatRuntime = runtime as VisualTraceStreamRuntime & {
        metadataHeartbeatTimer?: NodeJS.Timeout | null;
        lastFrameBody?: Buffer | null;
        lastFrameShape?: unknown;
      };
      if (heartbeatRuntime.metadataHeartbeatTimer) {
        clearInterval(heartbeatRuntime.metadataHeartbeatTimer);
        heartbeatRuntime.metadataHeartbeatTimer = null;
      }
      heartbeatRuntime.lastFrameBody = null;
      heartbeatRuntime.lastFrameShape = null;
  
      if (runtime.cdp) {
        await runtime.cdp.send("Page.stopScreencast").catch(() => undefined);
        await runtime.cdp.detach().catch(() => undefined);
        runtime.cdp = null;
      }
  
      for (const client of runtime.clients.values()) {
        client.close(1000, "Visual trace stream ended");
      }
      runtime.clients.clear();
      runtime.page = null;
      runtime.source = "waiting";
      this.streams.delete(runtime.sessionId);
  
      this.logger.info("Analysis visual trace stream stopped", {
        module: "core/module-ai/sessions",
        operation: "visual_trace_stream_stopped",
        sessionId: runtime.sessionId,
        reason,
      });
    }
  protected consumeToken(token: string): StreamTokenRecord | null {
      if (!token) return null;
  
      const record = this.tokens.get(token);
      this.tokens.delete(token);
  
      if (!record) return null;
      if (record.expiresAtEpochMs < Date.now()) return null;
  
      return record;
    }
  protected cleanupExpiredTokens(): void {
      const now = Date.now();
      for (const [token, record] of this.tokens) {
        if (record.expiresAtEpochMs < now) {
          this.tokens.delete(token);
        }
      }
    }
}
