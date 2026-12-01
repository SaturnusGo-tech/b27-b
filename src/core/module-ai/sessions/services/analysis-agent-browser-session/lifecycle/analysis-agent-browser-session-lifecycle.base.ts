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
import { AnalysisAgentBrowserSessionServiceStateBase } from "../state/analysis-agent-browser-session-state.base";

export abstract class AnalysisAgentBrowserSessionServiceLifecycleBase extends AnalysisAgentBrowserSessionServiceStateBase {
  /**
     * Briefly outlines an element so the human sees what the agent focuses on.
     * Best-effort, isBusy false, never throws.
     */
    async highlightElement(
      sessionId: string,
      selector: string,
      action?: string,
    ): Promise<boolean> {
      const session = this.sessions.get(sessionId);
      if (!session?.page) return false;
      if (action) session.currentAction = action;
  
      try {
        const count = await session.page
          .locator(selector)
          .count()
          .catch(() => 0);
        if (count <= 0) return false;
        await session.page
          .locator(selector)
          .first()
          .scrollIntoViewIfNeeded({ timeout: this.config.visualTrace.screenshotTimeoutMs })
          .catch(() => undefined);
  
        const box = await session.page
          .locator(selector)
          .first()
          .boundingBox()
          .catch(() => null);
        if (!box) return false;
  
        session.cursor = {
          x: Math.round(box.x + box.width / 2),
          y: Math.round(box.y + Math.min(box.height / 2, 80)),
        };
        session.focus = {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
        await session.page
          .waitForTimeout(Math.min(this.config.visualTrace.highlightHoldMs, 650))
          .catch(() => undefined);
        session.cursor = null;
        session.focus = null;
        return true;
      } catch {
        return false;
      }
    }
}
