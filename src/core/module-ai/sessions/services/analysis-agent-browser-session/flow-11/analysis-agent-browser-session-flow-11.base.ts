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
import { AnalysisAgentBrowserSessionServiceFlow10Base } from "../flow-10/analysis-agent-browser-session-flow-10.base";

export abstract class AnalysisAgentBrowserSessionServiceFlow11Base extends AnalysisAgentBrowserSessionServiceFlow10Base {
  /**
     * Scrolls to and highlights the nth history item. Degrades to plain scroll
     * when the Tracker history DOM is not resolvable.
     */
    async readHistoryItem(
      sessionId: string,
      index: number,
      action: string,
    ): Promise<string> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return "";
  
      session.currentAction = action;
      const selector = await session.page.evaluate((input) => {
        const marker = `sova-history-${input.index}-${Date.now()}`;
        for (const base of input.selectors) {
          try {
            const element = document.querySelectorAll(base)[input.index];
            if (!(element instanceof HTMLElement)) continue;
            element.setAttribute("data-sova-visual-target", marker);
            return `[data-sova-visual-target="${marker}"]`;
          } catch {
            continue;
          }
        }
        return null;
      }, { index, selectors: this.config.visualTrace.historyItemSelectors }).catch(() => null);
      if (selector) {
        const box = await session.page.locator(selector).first().boundingBox().catch(() => null);
        if (box) {
          await this.smoothScrollTo(sessionId, { selector, fallbackDeltaY: 540 }, action);
          await this.highlightElement(sessionId, selector);
          return this.readText(sessionId, selector);
        }
      }
  
      session.currentAction = `${action}: событие истории не найдено, перехожу дальше`;
      return "";
    }
  protected applyVisualMetadata(
      session: AnalysisAgentBrowserSession,
      outcome: VisualScrollOutcome,
      sessionId: string,
    ): void {
      session.cursor = outcome.cursor;
      if (outcome.focus) session.focus = outcome.focus;
  
      this.logger.info("Analysis agent browser scroll applied", {
        module: "core/module-ai/sessions",
        operation: "agent_browser_scroll",
        sessionId,
        containerFingerprint: outcome.containerFingerprint,
        beforeScrollTop: outcome.beforeScrollTop,
        afterScrollTop: outcome.afterScrollTop,
        fallbackUsed: outcome.fallbackUsed,
        fallbackReason: outcome.fallbackReason,
        scrolled: outcome.scrolled,
      });
    }
}
