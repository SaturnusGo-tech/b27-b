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
import { AnalysisVisualTraceStreamServiceLifecycleBase } from "../lifecycle/analysis-visual-trace-stream-lifecycle.base";

export abstract class AnalysisVisualTraceStreamServiceTokensBase extends AnalysisVisualTraceStreamServiceLifecycleBase {
  protected subscribe(
      sessionId: string,
      connection: MinimalWebSocketConnection,
      userId: string,
    ): void {
      const runtime = this.getOrCreateRuntime(sessionId);
      const clientId = randomBytes(12).toString("base64url");
  
      runtime.clients.set(clientId, connection);
  
      const cleanup = (): void => {
        runtime.clients.delete(clientId);
  
        if (runtime.clients.size === 0) {
          const timer = setTimeout(() => {
            if (runtime.clients.size === 0) {
              void this.stopRuntime(runtime, "idle_no_clients");
            }
          }, this.config.visualTrace.streamIdleCloseMs);
          timer.unref?.();
        }
      };
  
      connection.once("close", cleanup);
      connection.once("error", cleanup);
  
      this.logger.info("Analysis visual trace stream client connected", {
        module: "core/module-ai/sessions",
        operation: "visual_trace_stream_client_connected",
        sessionId,
        userId,
        clientCount: runtime.clients.size,
      });
  
      void this.ensureSource(runtime);
    }
  protected getOrCreateRuntime(sessionId: string): VisualTraceStreamRuntime {
      const existing = this.streams.get(sessionId);
      if (existing) return existing;
  
      const runtime: VisualTraceStreamRuntime = {
        sessionId,
        clients: new Map(),
        cdp: null,
        page: null,
        retryTimer: null,
        cdpFirstFrameTimer: null,
        screenshotTimer: null,
        source: "waiting",
        isStarting: false,
        sequence: 0,
      };
  
      this.streams.set(sessionId, runtime);
      return runtime;
    }
}
