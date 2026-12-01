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
import { AnalysisAgentBrowserSessionServiceScrollingBase } from "../scrolling/analysis-agent-browser-session-scrolling.base";

export abstract class AnalysisAgentBrowserSessionServiceTabsBase extends AnalysisAgentBrowserSessionServiceScrollingBase {
  /**
     * Smoothly scrolls the page (to a Y offset or to an element). Visible while
     * streamed: isBusy stays false and the in-page smooth scroll spans a tick.
     * Degrades to the jumpy scrollBy fallback if the element is missing.
     */
    async smoothScrollTo(
      sessionId: string,
      target: Readonly<{ y?: number; selector?: string; fallbackDeltaY: number }>,
      action: string,
    ): Promise<void> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return;
  
      session.currentAction = action;
      try {
        const outcome = await this.scrollInsidePage(session.page, {
          selector: target.selector,
          y: target.y,
          deltaY: target.fallbackDeltaY,
          durationMs: this.config.visualTrace.smoothScrollMs,
        });
        this.applyVisualMetadata(session, outcome, sessionId);
        if (!outcome.scrolled) {
          await this.scrollBy(sessionId, target.fallbackDeltaY, action);
        }
      } catch {
        await this.scrollBy(sessionId, target.fallbackDeltaY, action);
      }
    }
  async goBack(
      sessionId: string,
      action: string,
      taskKey: string | null = null,
    ): Promise<void> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return;
  
      session.isBusy = true;
      session.currentAction = action;
      session.currentTaskKey = taskKey;
      try {
        await session.page.goBack({
          waitUntil: "domcontentloaded",
          timeout: this.config.visualTrace.navigationTimeoutMs,
        }).catch(() => null);
        session.currentUrl = session.page.url();
        await this.settle(session.page);
      } finally {
        session.isBusy = false;
      }
    }
}
