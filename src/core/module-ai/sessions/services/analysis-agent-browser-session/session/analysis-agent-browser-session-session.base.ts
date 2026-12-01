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
import { AnalysisAgentBrowserSessionServiceRuntimeBase } from "../runtime/analysis-agent-browser-session-runtime.base";

export abstract class AnalysisAgentBrowserSessionServiceSessionBase extends AnalysisAgentBrowserSessionServiceRuntimeBase {
  /**
     * Lazily launches the logged-in browser for a session. Idempotent: repeated
     * calls reuse the existing live session.
     */
    async ensureSession(sessionId: string): Promise<void> {
      const existing = this.sessions.get(sessionId);
      if (existing?.page) return;
  
      const { browser, context, page } = await this.launcher.launch();
      page.setDefaultNavigationTimeout(this.config.visualTrace.navigationTimeoutMs);
      page.setDefaultTimeout(this.config.visualTrace.screenshotTimeoutMs);
  
      this.sessions.set(sessionId, {
        browser,
        context,
        page,
        currentAction: null,
        currentUrl: null,
        currentTaskKey: null,
        cursor: null,
        focus: null,
        isBusy: false,
      });
    }
}
