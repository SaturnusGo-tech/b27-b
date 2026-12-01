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
export abstract class AnalysisVisualTraceStreamServiceRuntimeBase {
  protected abstract readonly config: AppConfigService;
  protected abstract readonly traces: AnalysisVisualTraceService;
  protected abstract readonly logger: StructuredLoggerService;
  protected abstract readonly httpAdapterHost: HttpAdapterHost;
  protected readonly tokens = new Map<string, StreamTokenRecord>();
  protected readonly streams = new Map<string, VisualTraceStreamRuntime>();
  protected httpServer: Server | null = null;
  protected readonly handleUpgradeBound = this.handleUpgrade.bind(this);
  abstract onApplicationBootstrap(): void;
  abstract onApplicationShutdown(): Promise<void>;
  abstract createStreamToken(sessionId: string, userId: string): AnalysisVisualTraceStreamToken;
  protected abstract handleUpgrade(
      request: IncomingMessage,
      socket: Socket,
      head: Buffer,
    ): void;
  protected abstract subscribe(
      sessionId: string,
      connection: MinimalWebSocketConnection,
      userId: string,
    ): void;
  protected abstract getOrCreateRuntime(sessionId: string): VisualTraceStreamRuntime;
  protected abstract ensureSource(runtime: VisualTraceStreamRuntime): Promise<void>;
  protected abstract startCdpScreencast(
      runtime: VisualTraceStreamRuntime,
      page: Page,
    ): Promise<void>;
  protected abstract startScreenshotFallback(
      runtime: VisualTraceStreamRuntime,
      page: Page,
    ): void;
  protected abstract handleCdpFrame(
      runtime: VisualTraceStreamRuntime,
      event: CdpScreencastFrameEvent,
    ): Promise<void>;
  protected abstract fallbackFromSilentCdp(runtime: VisualTraceStreamRuntime): Promise<void>;
  protected abstract buildFrameMetadata(
      runtime: VisualTraceStreamRuntime,
      runtimeMetadata: AnalysisVisualTraceStreamRuntimeMetadata,
      frame: Readonly<{
        source: "cdp_screencast" | "screenshot_fallback";
        mime: "image/jpeg" | "image/png";
        width: number;
        height: number;
        pageScaleFactor: number;
        scrollOffsetX: number;
        scrollOffsetY: number;
      }>,
    ): AnalysisVisualTraceFrameMetadata;
  protected abstract broadcast(
      runtime: VisualTraceStreamRuntime,
      metadata: AnalysisVisualTraceFrameMetadata,
      body: Buffer,
    ): void;
  protected abstract scheduleSourceRetry(runtime: VisualTraceStreamRuntime): void;
  protected abstract stopRuntime(
      runtime: VisualTraceStreamRuntime,
      reason: string,
    ): Promise<void>;
  protected abstract consumeToken(token: string): StreamTokenRecord | null;
  protected abstract cleanupExpiredTokens(): void;
  protected abstract safeErrorMessage(error: unknown): string;
}
