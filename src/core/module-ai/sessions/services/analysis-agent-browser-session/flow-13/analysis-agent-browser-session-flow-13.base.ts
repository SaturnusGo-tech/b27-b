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
import { AnalysisAgentBrowserSessionServiceFlow12Base } from "../flow-12/analysis-agent-browser-session-flow-12.base";

export abstract class AnalysisAgentBrowserSessionServiceFlow13Base extends AnalysisAgentBrowserSessionServiceFlow12Base {
  async close(sessionId: string): Promise<void> {
      const session = this.sessions.get(sessionId);
      if (!session) return;
  
      this.sessions.delete(sessionId);
      await session.context?.close().catch(() => undefined);
      await session.browser?.close().catch(() => undefined);
    }
  async onApplicationShutdown(): Promise<void> {
      await Promise.all(
        [...this.sessions.keys()].map((sessionId) => this.close(sessionId)),
      );
    }
}
