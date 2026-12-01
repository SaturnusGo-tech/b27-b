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

type CachedFrameShape = Readonly<{
  source: "cdp_screencast" | "screenshot_fallback";
  mime: "image/jpeg" | "image/png";
  width: number;
  height: number;
  pageScaleFactor: number;
  scrollOffsetX: number;
  scrollOffsetY: number;
}>;

type VisualTraceStreamRuntimeWithHeartbeat = VisualTraceStreamRuntime & {
  metadataHeartbeatTimer?: NodeJS.Timeout | null;
  lastFrameBody?: Buffer | null;
  lastFrameShape?: CachedFrameShape | null;
};

const STREAM_ROUTE = /^\/api\/analysis\/sessions\/([0-9a-fA-F-]{36})\/visual-trace\/stream$/;
import { AnalysisVisualTraceStreamServiceCdpBase } from "../cdp/analysis-visual-trace-stream-cdp.base";

const FRAME_ACTION_MAX_CHARS = 900;
const FRAME_TITLE_MAX_CHARS = 240;
const FRAME_TASK_KEY_MAX_CHARS = 128;
const FRAME_URL_MAX_CHARS = 2048;

export abstract class AnalysisVisualTraceStreamServiceFallbackBase extends AnalysisVisualTraceStreamServiceCdpBase {
  protected buildFrameMetadata(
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
    ): AnalysisVisualTraceFrameMetadata {
      runtime.sequence += 1;
  
      return {
        protocolVersion: 1,
        type: "frame",
        sessionId: runtime.sessionId,
        sequence: runtime.sequence,
        source: frame.source,
        mime: frame.mime,
        width: Math.max(1, Math.round(frame.width)),
        height: Math.max(1, Math.round(frame.height)),
        deviceScaleFactor: runtimeMetadata.deviceScaleFactor,
        pageScaleFactor: frame.pageScaleFactor,
        scrollOffsetX: frame.scrollOffsetX,
        scrollOffsetY: frame.scrollOffsetY,
        browserState: runtimeMetadata.browserState,
        action: this.safeFrameText(runtimeMetadata.action, FRAME_ACTION_MAX_CHARS),
        taskKey: this.safeFrameText(runtimeMetadata.taskKey, FRAME_TASK_KEY_MAX_CHARS),
        url: this.safeFrameText(runtimeMetadata.url, FRAME_URL_MAX_CHARS),
        title: this.safeFrameText(runtimeMetadata.title, FRAME_TITLE_MAX_CHARS),
        cursor: runtimeMetadata.cursor,
        focus: runtimeMetadata.focus,
        capturedAt: new Date().toISOString(),
        sentAtEpochMs: Date.now(),
      };
    }
  protected broadcast(
      runtime: VisualTraceStreamRuntime,
      metadata: AnalysisVisualTraceFrameMetadata,
      body: Buffer,
    ): void {
      this.rememberFrame(runtime, metadata, body);
      this.sendFramePacket(runtime, metadata, body);
    }
  private rememberFrame(
      runtime: VisualTraceStreamRuntime,
      metadata: AnalysisVisualTraceFrameMetadata,
      body: Buffer,
    ): void {
      const cached = runtime as VisualTraceStreamRuntimeWithHeartbeat;
      cached.lastFrameBody = body;
      cached.lastFrameShape = {
        source: metadata.source,
        mime: metadata.mime,
        width: metadata.width,
        height: metadata.height,
        pageScaleFactor: metadata.pageScaleFactor,
        scrollOffsetX: metadata.scrollOffsetX,
        scrollOffsetY: metadata.scrollOffsetY,
      };
      if (cached.metadataHeartbeatTimer) return;
      const heartbeatMs = Math.max(350, this.config.visualTrace.liveFrameMs);
      cached.metadataHeartbeatTimer = setInterval(() => {
        this.broadcastMetadataHeartbeat(cached);
      }, heartbeatMs);
      cached.metadataHeartbeatTimer.unref?.();
    }
  private broadcastMetadataHeartbeat(runtime: VisualTraceStreamRuntimeWithHeartbeat): void {
      if (runtime.clients.size === 0) return;
      if (!runtime.lastFrameBody || !runtime.lastFrameShape) return;
      const runtimeMetadata = this.traces.getStreamRuntimeMetadata(runtime.sessionId);
      if (!runtimeMetadata.running) return;
      const metadata = this.buildFrameMetadata(
        runtime,
        runtimeMetadata,
        runtime.lastFrameShape,
      );
      this.sendFramePacket(runtime, metadata, runtime.lastFrameBody);
    }
  private sendFramePacket(
      runtime: VisualTraceStreamRuntime,
      metadata: AnalysisVisualTraceFrameMetadata,
      body: Buffer,
    ): void {
      let packet: Buffer;

      try {
        packet = encodeAnalysisVisualTraceFrame(metadata, body);
      } catch (error) {
        this.logger.warn("Analysis visual trace frame skipped before broadcast", {
          module: "core/module-ai/sessions",
          operation: "visual_trace_frame_encode_skipped",
          sessionId: runtime.sessionId,
          metadataBytes: Buffer.byteLength(JSON.stringify(metadata), "utf8"),
          imageBytes: body.length,
          errorMessage: this.safeErrorMessage(error),
        });
        return;
      }

      const now = Date.now();
      const minIntervalMs = Math.floor(1000 / this.config.visualTrace.streamFps);
  
      for (const [clientId, client] of runtime.clients) {
        if (client.closed) {
          runtime.clients.delete(clientId);
          continue;
        }
  
        const clientAny = client as MinimalWebSocketConnection & { lastSentAtEpochMs?: number };
        const lastSentAtEpochMs = clientAny.lastSentAtEpochMs ?? 0;
        if (now - lastSentAtEpochMs < minIntervalMs) {
          continue;
        }
  
        if (client.bufferedAmount > this.config.visualTrace.streamWsMaxBufferedBytes) {
          continue;
        }
  
        clientAny.lastSentAtEpochMs = now;
        const written = client.sendBinary(packet);
        if (!written && client.bufferedAmount > this.config.visualTrace.streamWsMaxBufferedBytes) {
          client.close(1013, "Visual trace stream backpressure");
        }
      }
    }

  private safeFrameText(value: string | null, maxChars: number): string | null {
      const normalized = value?.trim();
      if (!normalized) return null;
      if (normalized.length <= maxChars) return normalized;
      return `${normalized.slice(0, Math.max(0, maxChars - 1))}…`;
    }
}
