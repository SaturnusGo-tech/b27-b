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
import { AnalysisAgentBrowserSessionServiceDocumentsBase } from "../documents/analysis-agent-browser-session-documents.base";

export abstract class AnalysisAgentBrowserSessionServiceStateBase extends AnalysisAgentBrowserSessionServiceDocumentsBase {
  /** Clicks the attachments tab via the first resolving allow-listed selector. */
    async openAttachmentsTab(sessionId: string, action: string): Promise<boolean> {
      for (const selector of this.config.visualTrace.attachmentsTabSelectors) {
        if (await this.clickSafe(sessionId, selector, action)) return true;
      }
      return false;
    }
  /** Clicks the history/changelog tab via the first resolving allow-listed selector. */
    async openHistoryTab(sessionId: string, action: string): Promise<boolean> {
      for (const selector of this.config.visualTrace.historyTabSelectors) {
        if (await this.clickSafe(sessionId, selector, action)) return true;
      }
      return false;
    }
}
