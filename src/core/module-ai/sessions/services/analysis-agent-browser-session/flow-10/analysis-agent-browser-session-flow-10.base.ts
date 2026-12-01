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
import { AnalysisAgentBrowserSessionServiceLifecycleBase } from "../lifecycle/analysis-agent-browser-session-lifecycle.base";

export abstract class AnalysisAgentBrowserSessionServiceFlow10Base extends AnalysisAgentBrowserSessionServiceLifecycleBase {
  /**
     * Scrolls to and highlights the nth comment, then reads it. Degrades to a
     * plain scroll when the comment list is absent.
     */
    async readComment(
      sessionId: string,
      index: number,
      action: string,
    ): Promise<string> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return "";
  
      session.currentAction = action;
      const selector = await session.page.evaluate((input) => {
        const marker = `sova-comment-${input.index}-${Date.now()}`;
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
      }, { index, selectors: this.config.visualTrace.commentItemSelectors }).catch(() => null);
      if (selector) {
        const box = await session.page.locator(selector).first().boundingBox().catch(() => null);
        if (box) {
          await this.smoothScrollTo(sessionId, { selector, fallbackDeltaY: 600 }, action);
          await this.highlightElement(sessionId, selector);
          return this.readText(sessionId, selector);
        }
      }
  
      session.currentAction = `${action}: комментарий не найден, перехожу дальше`;
      return "";
    }
}
