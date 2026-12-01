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
export abstract class AnalysisVisualTraceServiceRuntimeBase {
  protected abstract readonly config: AppConfigService;
  protected abstract readonly events: ProgressEventsRepository;
  protected abstract readonly targets: AnalysisVisualTraceTargetResolverService;
  protected abstract readonly launcher: AnalysisBrowserLauncherService;
  protected abstract readonly agentBrowser: AnalysisAgentBrowserSessionService;
  protected abstract readonly logger: StructuredLoggerService;
  protected readonly sessions = new Map<string, AnalysisVisualTraceRuntime>();
  abstract getSnapshot(sessionId: string): AnalysisVisualTraceSnapshot;
  abstract start(sessionId: string): Promise<AnalysisVisualTraceSnapshot>;
  abstract stop(sessionId: string): Promise<AnalysisVisualTraceSnapshot>;
  abstract getFrame(sessionId: string): AnalysisVisualTraceFrame | null;
  abstract getStreamTarget(sessionId: string): AnalysisVisualTraceStreamTarget | null;
  abstract getStreamRuntimeMetadata( sessionId: string, ): AnalysisVisualTraceStreamRuntimeMetadata;
  abstract onApplicationShutdown(): Promise<void>;
  protected abstract createRuntime(sessionId: string): AnalysisVisualTraceRuntime;
  protected abstract schedule(sessionId: string, runtime: AnalysisVisualTraceRuntime): void;
  protected abstract poll( sessionId: string, runtime: AnalysisVisualTraceRuntime, ): Promise<void>;
  protected abstract pollAttached( sessionId: string, runtime: AnalysisVisualTraceRuntime, ): Promise<boolean>;
  protected abstract applyTarget( runtime: AnalysisVisualTraceRuntime, target: AnalysisVisualTraceTarget, ): Promise<void>;
  protected abstract sharesAgentProfile(): boolean;
  protected abstract isTerminalEvent(event: AnalysisVisualTraceProgressEvent): boolean;
  protected abstract stopIfTerminalReached( sessionId: string, runtime: AnalysisVisualTraceRuntime, ): Promise<boolean>;
  protected abstract closeAfterTerminal( sessionId: string, runtime: AnalysisVisualTraceRuntime, event: AnalysisVisualTraceProgressEvent, ): Promise<void>;
  protected abstract terminalAction(event: AnalysisVisualTraceProgressEvent): string;
  protected abstract closedTerminalAction(event: AnalysisVisualTraceProgressEvent): string;
  protected abstract isDwellBlocked( runtime: AnalysisVisualTraceRuntime, target: AnalysisVisualTraceTarget, ): boolean;
  protected abstract refreshCurrentPage( runtime: AnalysisVisualTraceRuntime, ): Promise<void>;
  protected abstract settlePage(page: import("playwright").Page): Promise<void>;
  protected abstract visualTraceTickIntervalMs(): number;
  protected abstract installOverlay( page: import("playwright").Page, overlay: VisualTraceOverlayInput, ): Promise<void>;
  protected abstract renderIdlePage(runtime: AnalysisVisualTraceRuntime): Promise<void>;
  protected abstract renderActionPage( runtime: AnalysisVisualTraceRuntime, target: AnalysisVisualTraceTarget, ): Promise<void>;
  protected abstract capture( runtime: AnalysisVisualTraceRuntime, options?: VisualTraceCaptureOptions, ): Promise<void>;
  protected abstract closeRuntime( runtime: AnalysisVisualTraceRuntime, markStopped: boolean, ): Promise<void>;
  protected abstract streamBrowserState( snapshot: AnalysisVisualTraceSnapshot, ): AnalysisVisualTraceStreamRuntimeMetadata["browserState"];
  protected abstract disabledSnapshot(sessionId: string): AnalysisVisualTraceSnapshot;
  protected abstract idleSnapshot(sessionId: string): AnalysisVisualTraceSnapshot;
  protected abstract updateSnapshot( runtime: AnalysisVisualTraceRuntime, patch: Partial<AnalysisVisualTraceSnapshot>, ): void;
  protected abstract frameUrl(sessionId: string, version: number): string;
  protected abstract captureFingerprint(runtime: AnalysisVisualTraceRuntime): string;
  protected abstract safeTitle(page: import("playwright").Page): Promise<string | null>;
  protected abstract safeErrorMessage(error: unknown): string;
  protected abstract browserStartHint(errorCode: string): string | null;
  protected abstract classifyStartError(errorMessage: string): string;
  protected abstract targetTitle(target: AnalysisVisualTraceTarget): string;
  protected abstract targetKindLabel(kind: AnalysisVisualTraceTarget["kind"]): string;
  protected abstract traceHtml( title: string, message: string, options?: Readonly<{ subtitle?: string | null; details?: readonly string[]; }>, ): string;
  protected abstract escapeHtml(value: string): string;
}
