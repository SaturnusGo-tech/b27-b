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
import { AnalysisAgentBrowserSessionServiceFlow11Base } from "../flow-11/analysis-agent-browser-session-flow-11.base";

export abstract class AnalysisAgentBrowserSessionServiceFlow12Base extends AnalysisAgentBrowserSessionServiceFlow11Base {
  protected documentPreviewHtml(document: VisualDocumentPreview): string { const text = this.escapeHtml(document.text || "Текст документа недоступен."); const title = this.escapeHtml(document.title); const sourceId = this.escapeHtml(document.sourceId); const url = this.escapeHtml(document.url); const family = this.escapeHtml(document.contentFamily); const tool = this.escapeHtml(document.readerToolName); return `<!doctype html> <html lang="ru"> <head> <meta charset="utf-8" /> <meta name="viewport" content="width=device-width, initial-scale=1" /> <title>${title}</title> <style> :root { color-scheme: light; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f2329; background: #f5f7fb; } * { box-sizing: border-box; } body { margin: 0; min-height: 100vh; background: #f5f7fb; } header { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 14px; padding: 18px 28px; border-bottom: 1px solid rgba(20, 32, 54, 0.1); background: rgba(255, 255, 255, 0.94); backdrop-filter: blur(12px); } .badge { display: inline-flex; width: 42px; height: 42px; align-items: center; justify-content: center; border-radius: 12px; background: #306ce3; color: #fff; font-weight: 800; } h1 { margin: 0; font-size: 24px; line-height: 1.2; } .meta { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; color: #6b7280; font-size: 13px; } main { max-width: 980px; margin: 28px auto; padding: 0 24px 48px; } .card { border: 1px solid rgba(20, 32, 54, 0.1); border-radius: 18px; background: #fff; box-shadow: 0 10px 32px rgba(18, 28, 46, 0.08); overflow: hidden; } .source { padding: 16px 20px; border-bottom: 1px solid rgba(20, 32, 54, 0.08); color: #4b5563; font-size: 13px; word-break: break-all; } pre { margin: 0; padding: 24px; white-space: pre-wrap; overflow-wrap: anywhere; font: 15px/1.62 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: #1f2329; } </style> </head> <body> <header> <div class="badge">S</div> <div> <h1>${title}</h1> <div class="meta"> <span>source: ${sourceId}</span> <span>family: ${family}</span> <span>tool: ${tool}</span> </div> </div> </header> <main> <section class="card"> <div class="source">${url}</div> <pre>${text}</pre> </section> </main> </body> </html>`; }
  protected escapeHtml(value: string): string {
      return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }
  setAction(sessionId: string, action: string, taskKey: string | null = null): void {
      const session = this.sessions.get(sessionId);
      if (!session) return;
      session.currentAction = action;
      if (taskKey !== null) session.currentTaskKey = taskKey;
    }
  /**
     * Read-only view for the streamer. Returns null when no live session exists
     * (the streamer then falls back to event-replay).
     */
    getState(sessionId: string): AnalysisAgentBrowserSessionState | null {
      const session = this.sessions.get(sessionId);
      if (!session?.page || session.page.isClosed()) return null;
  
      return {
        page: session.page,
        currentAction: session.currentAction,
        currentUrl: session.currentUrl,
        currentTaskKey: session.currentTaskKey,
        cursor: session.cursor,
        focus: session.focus,
      };
    }
  isBusy(sessionId: string): boolean {
      return this.sessions.get(sessionId)?.isBusy ?? false;
    }
}
