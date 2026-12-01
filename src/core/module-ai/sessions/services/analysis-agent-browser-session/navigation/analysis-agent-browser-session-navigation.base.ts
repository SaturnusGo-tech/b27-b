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
import { AnalysisAgentBrowserSessionServiceSessionBase } from "../session/analysis-agent-browser-session-session.base";

export abstract class AnalysisAgentBrowserSessionServiceNavigationBase extends AnalysisAgentBrowserSessionServiceSessionBase {
  async navigateTo(
      sessionId: string,
      url: string,
      action: string,
      taskKey: string | null = null,
      options: Readonly<{ fast?: boolean }> = {},
    ): Promise<boolean> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return false;
  
      session.currentAction = action;
      session.currentTaskKey = taskKey;
      session.currentUrl = url;
      const stopPulse = this.startActionPulse(session, [
        action,
        "Открываю страницу в браузере агента",
        "Жду, пока интерфейс отрисует задачу",
        "Проверяю, что контент доступен для чтения",
      ], taskKey);
      try {
        await session.page.goto(url, {
          waitUntil: "domcontentloaded",
          timeout: this.config.visualTrace.navigationTimeoutMs,
        });
        session.currentUrl = url;
        session.currentAction = options.fast
          ? "Страница открыта, перехожу к следующему действию"
          : "Страница открыта, собираю видимый контекст";
        if (options.fast) {
          await session.page.waitForTimeout(250).catch(() => undefined);
        } else {
          // Let the Tracker SPA actually paint before we mark the page idle, so the
          // streamer captures the rendered task rather than an empty shell.
          await this.settle(session.page);
        }
        return !session.page.isClosed();
      } catch {
        return false;
      } finally {
        stopPulse();
        session.currentAction = action;
        session.isBusy = false;
      }
    }
  protected startActionPulse(
      session: AnalysisAgentBrowserSession,
      messages: readonly string[],
      taskKey: string | null,
    ): () => void {
      if (messages.length === 0) return () => undefined;
      let index = 0;
      session.currentAction = messages[0] ?? session.currentAction;
      session.currentTaskKey = taskKey;
      const intervalMs = Math.max(
        250,
        this.config.visualTrace.navigationPulseIntervalMs,
      );
      const timer = setInterval(() => {
        index = (index + 1) % messages.length;
        session.currentAction = messages[index] ?? session.currentAction;
        session.currentTaskKey = taskKey;
      }, intervalMs);
      timer.unref?.();
      return () => clearInterval(timer);
    }
}
