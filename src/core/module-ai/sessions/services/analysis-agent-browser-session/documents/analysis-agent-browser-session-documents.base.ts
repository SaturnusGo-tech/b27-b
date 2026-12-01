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
import { AnalysisAgentBrowserSessionServiceCursorBase } from "../cursor/analysis-agent-browser-session-cursor.base";

export abstract class AnalysisAgentBrowserSessionServiceDocumentsBase extends AnalysisAgentBrowserSessionServiceCursorBase {
  /**
     * Glides the cursor to a SAFE element, pulses a tap, then performs a REAL
     * Playwright click. Only ever called with allow-listed selectors (comment
     * tab / expanders). Honours the safeClicks kill-switch and never throws into
     * the caller. Brief isBusy window around the click so the streamer does not
     * screenshot the exact tab-swap frame.
     */
    async clickSafe(
      sessionId: string,
      selector: string,
      action: string,
    ): Promise<boolean> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return false;
  
      const moved = await this.moveCursorToSelector(sessionId, selector, action);
      if (!moved) return false;
  
      if (!this.config.analysisAgent.safeClicksEnabled) {
        session.cursor = null;
        session.focus = null;
        return false; // kill-switch: show the cursor, do not actually click
      }
  
      session.isBusy = true;
      try {
        await session.page.locator(selector).first().click({
          timeout: Math.min(this.config.visualTrace.navigationTimeoutMs, 900),
        });
        await session.page
          .waitForTimeout(Math.min(this.config.visualTrace.renderSettleMs, 260))
          .catch(() => undefined);
        return true;
      } catch {
        return false;
      } finally {
        session.isBusy = false;
        session.cursor = null;
        session.focus = null;
      }
    }
  /** Clicks the comments tab via the first resolving allow-listed selector. */
    async openCommentsTab(sessionId: string, action: string): Promise<boolean> {
      for (const selector of this.config.visualTrace.commentsTabSelectors) {
        if (await this.clickSafe(sessionId, selector, action)) return true;
      }
      return false;
    }
}
