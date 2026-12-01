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
import { AnalysisAgentBrowserSessionServiceReadingBase } from "../reading/analysis-agent-browser-session-reading.base";

export abstract class AnalysisAgentBrowserSessionServiceScrollingBase extends AnalysisAgentBrowserSessionServiceReadingBase {
  protected async settle(page: import("playwright").Page): Promise<void> {
      const cap = Math.max(
        120,
        Math.min(
          this.config.visualTrace.renderSettleMs,
          this.config.visualTrace.navigationSettleSoftMs,
        ),
      );
      if (this.config.visualTrace.waitForNetworkIdle) {
        await page.waitForLoadState("networkidle", { timeout: cap }).catch(() => undefined);
      } else {
        await page.waitForTimeout(cap).catch(() => undefined);
      }
    }
  async scrollBy(sessionId: string, deltaY: number, action: string): Promise<void> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return;
  
      session.currentAction = action;
      const outcome = await this.scrollInsidePage(session.page, {
        deltaY,
        durationMs: this.config.visualTrace.smoothScrollMs,
      }).catch(() => null);
      if (outcome) this.applyVisualMetadata(session, outcome, sessionId);
    }
  async readText(sessionId: string, selector: string): Promise<string> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return "";
  
      try {
        const text = await session.page.locator(selector).first().innerText({
          timeout: this.config.visualTrace.screenshotTimeoutMs,
        });
        return text.trim();
      } catch {
        return "";
      }
    }
}
