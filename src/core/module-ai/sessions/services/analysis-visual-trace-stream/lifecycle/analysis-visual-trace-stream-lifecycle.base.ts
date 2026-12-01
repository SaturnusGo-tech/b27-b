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
import { AnalysisVisualTraceStreamServiceRuntimeBase } from "../runtime/analysis-visual-trace-stream-runtime.base";

export abstract class AnalysisVisualTraceStreamServiceLifecycleBase extends AnalysisVisualTraceStreamServiceRuntimeBase {
  onApplicationBootstrap(): void {
      const adapter = this.httpAdapterHost.httpAdapter;
      if (!adapter) return;
  
      const server = adapter.getHttpServer() as Server | undefined;
      if (!server || typeof server.on !== "function") return;
  
      this.httpServer = server;
      server.on("upgrade", this.handleUpgradeBound);
  
      this.logger.info("Analysis visual trace WebSocket stream endpoint registered", {
        module: "core/module-ai/sessions",
        operation: "visual_trace_stream_register",
        route: "/api/analysis/sessions/:sessionId/visual-trace/stream",
      });
    }
  async onApplicationShutdown(): Promise<void> {
      if (this.httpServer) {
        this.httpServer.off("upgrade", this.handleUpgradeBound);
        this.httpServer = null;
      }
  
      await Promise.all([...this.streams.values()].map((runtime) => this.stopRuntime(runtime, "application_shutdown")));
      this.tokens.clear();
    }
  createStreamToken(sessionId: string, userId: string): AnalysisVisualTraceStreamToken {
      this.cleanupExpiredTokens();
  
      const token = randomBytes(32).toString("base64url");
      const expiresAtEpochMs = Date.now() + this.config.visualTrace.streamTokenTtlMs;
      const streamPath = `/api/analysis/sessions/${encodeURIComponent(sessionId)}/visual-trace/stream?token=${encodeURIComponent(token)}`;
  
      this.tokens.set(token, {
        sessionId,
        userId,
        expiresAtEpochMs,
      });
  
      return {
        sessionId,
        streamPath,
        expiresAt: new Date(expiresAtEpochMs).toISOString(),
      };
    }
  protected handleUpgrade(
      request: IncomingMessage,
      socket: Socket,
      head: Buffer,
    ): void {
      const rawUrl = request.url ?? "";
      let url: URL;
  
      try {
        url = new URL(rawUrl, "http://localhost");
      } catch {
        writeHttpUpgradeError(socket, 400, "Invalid visual trace stream URL");
        return;
      }
  
      const match = STREAM_ROUTE.exec(url.pathname);
      if (!match?.[1]) return;
  
      const sessionId = match[1].toLowerCase();
      const token = url.searchParams.get("token") ?? "";
      const tokenRecord = this.consumeToken(token);
  
      if (!tokenRecord || tokenRecord.sessionId.toLowerCase() !== sessionId) {
        writeHttpUpgradeError(socket, 401, "Visual trace stream token is invalid or expired");
        return;
      }
  
      const connection = MinimalWebSocketConnection.accept(request, socket, head);
      if (!connection) return;
  
      this.subscribe(sessionId, connection, tokenRecord.userId);
    }
}
