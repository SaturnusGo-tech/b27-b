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
import { AnalysisAgentBrowserSessionServiceNavigationBase } from "../navigation/analysis-agent-browser-session-navigation.base";

export abstract class AnalysisAgentBrowserSessionServiceReadingBase extends AnalysisAgentBrowserSessionServiceNavigationBase {
  async renderDocumentPreview(
      sessionId: string,
      document: VisualDocumentPreview,
      action: string,
      taskKey: string | null = null,
    ): Promise<boolean> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return false;
  
      session.currentAction = action;
      session.currentTaskKey = taskKey;
      session.currentUrl = document.url;
      const stopPulse = this.startActionPulse(session, [
        action,
        `Открываю ${document.contentFamily}-документ через SOVA reader`,
        "Показываю извлечённый текст и ключевые фрагменты",
        "Сверяю документ с задачей и комментариями",
      ], taskKey);
      try {
        await session.page.setContent(this.documentPreviewHtml(document), {
          timeout: this.config.visualTrace.navigationTimeoutMs,
          waitUntil: "domcontentloaded",
        });
        session.currentUrl = document.url;
        await session.page
          .waitForTimeout(Math.min(this.config.visualTrace.renderSettleMs, 600))
          .catch(() => undefined);
        return true;
      } catch {
        return false;
      } finally {
        stopPulse();
        session.currentAction = action;
        session.isBusy = false;
      }
    }
  /**
     * Hold the current step on screen long enough for a human to watch it before
     * the agent moves to the next action. The page stays interactive and isBusy
     * stays false, so the streamer keeps capturing fresh frames during the dwell;
     * only the agent's own next step is delayed.
     */
    async dwell(sessionId: string, fraction = 1): Promise<void> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return;
      const normalizedFraction = Math.max(0, fraction);
      const base =
        normalizedFraction < 0.65
          ? this.config.visualTrace.agentMicroDwellMs
          : this.config.visualTrace.agentSceneDwellMs;
      const ms = Math.max(
        120,
        Math.min(
          this.config.visualTrace.minPageDwellMs,
          Math.round(base * Math.max(normalizedFraction, 0.55)),
        ),
      );
      await session.page.waitForTimeout(ms).catch(() => undefined);
    }
}
