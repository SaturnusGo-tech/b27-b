import { Injectable, OnApplicationShutdown } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AnalysisBrowserLauncherService } from "../../analysis-browser-launcher/analysis-browser-launcher.service";
import type {
  AnalysisAgentBrowserSession,
  AnalysisAgentBrowserSessionState,
} from "../../../types/analysis-agent-browser-session/analysis-agent-browser-session.types";

type VisualScrollTarget = Readonly<{
  selector?: string;
  y?: number;
  deltaY?: number;
  durationMs: number;
}>;

type VisualScrollOutcome = Readonly<{
  scrolled: boolean;
  cursor: Readonly<{ x: number; y: number }> | null;
  focus: Readonly<{ x: number; y: number; width: number; height: number }> | null;
  containerFingerprint: string | null;
  beforeScrollTop: number | null;
  afterScrollTop: number | null;
  fallbackUsed: boolean;
  fallbackReason: string | null;
}>;

type VisualDocumentPreview = Readonly<{
  title: string;
  sourceId: string;
  url: string;
  contentFamily: string;
  readerToolName: string;
  text: string;
}>;
export abstract class AnalysisAgentBrowserSessionServiceRuntimeBase {
  protected abstract readonly launcher: AnalysisBrowserLauncherService;
  protected abstract readonly config: AppConfigService;
  protected abstract readonly logger: StructuredLoggerService;
  protected readonly sessions = new Map<string, AnalysisAgentBrowserSession>();
  abstract ensureSession(sessionId: string): Promise<void>;
  abstract navigateTo( sessionId: string, url: string, action: string, taskKey?: string | null, options?: Readonly<{ fast?: boolean }>, ): Promise<boolean>;
  abstract renderDocumentPreview( sessionId: string, document: VisualDocumentPreview, action: string, taskKey?: string | null, ): Promise<boolean>;
  abstract dwell(sessionId: string, fraction?: number): Promise<void>;
  protected abstract settle(page: import("playwright").Page): Promise<void>;
  abstract scrollBy(sessionId: string, deltaY: number, action: string): Promise<void>;
  abstract readText(sessionId: string, selector: string): Promise<string>;
  abstract smoothScrollTo( sessionId: string, target: Readonly<{ y?: number; selector?: string; fallbackDeltaY: number }>, action: string, ): Promise<void>;
  abstract goBack( sessionId: string, action: string, taskKey?: string | null, ): Promise<void>;
  protected abstract scrollInsidePage( page: import("playwright").Page, target: VisualScrollTarget, ): Promise<VisualScrollOutcome>;
  abstract moveCursorToSelector( sessionId: string, selector: string, action: string, ): Promise<boolean>;
  abstract clickSafe( sessionId: string, selector: string, action: string, ): Promise<boolean>;
  abstract openCommentsTab(sessionId: string, action: string): Promise<boolean>;
  abstract openAttachmentsTab(sessionId: string, action: string): Promise<boolean>;
  abstract openHistoryTab(sessionId: string, action: string): Promise<boolean>;
  abstract highlightElement( sessionId: string, selector: string, action?: string, ): Promise<boolean>;
  abstract readComment( sessionId: string, index: number, action: string, ): Promise<string>;
  abstract readHistoryItem( sessionId: string, index: number, action: string, ): Promise<string>;
  protected abstract applyVisualMetadata( session: AnalysisAgentBrowserSession, outcome: VisualScrollOutcome, sessionId: string, ): void;
  protected abstract documentPreviewHtml(document: VisualDocumentPreview): string;
  protected abstract escapeHtml(value: string): string;
  abstract setAction(sessionId: string, action: string, taskKey?: string | null): void;
  abstract getState(sessionId: string): AnalysisAgentBrowserSessionState | null;
  abstract isBusy(sessionId: string): boolean;
  abstract close(sessionId: string): Promise<void>;
  abstract onApplicationShutdown(): Promise<void>;
}
