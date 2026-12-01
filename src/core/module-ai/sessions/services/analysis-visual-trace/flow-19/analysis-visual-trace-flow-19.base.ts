import { Injectable, OnApplicationShutdown } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { ProgressEventsRepository } from "../../../../../../sub-modules/progress/events/repositories/progress-events/progress-events.repository";
import type {
  AnalysisVisualTraceFrame,
  AnalysisVisualTraceProgressEvent,
  AnalysisVisualTraceRuntime,
  AnalysisVisualTraceSnapshot,
  AnalysisVisualTraceTarget,
} from "../../../types/analysis-visual-trace/analysis-visual-trace.types";
import { AnalysisAgentBrowserSessionService } from "../../analysis-agent-browser-session/analysis-agent-browser-session.service";
import { AnalysisBrowserLauncherService } from "../../analysis-browser-launcher/analysis-browser-launcher.service";
import { AnalysisVisualTraceTargetResolverService } from "../../analysis-visual-trace-target-resolver/analysis-visual-trace-target-resolver.service";
import type {
  AnalysisVisualTraceStreamRuntimeMetadata,
  AnalysisVisualTraceStreamTarget,
} from "../../analysis-visual-trace-stream/contracts/analysis-visual-trace-stream.types";

type VisualTraceOverlayInput = Readonly<{
  action: string;
  taskKey: string | null;
  sequence: number;
}>;

type VisualTraceCaptureOptions = Readonly<{
  force?: boolean;
  live?: boolean;
}>;
import { AnalysisVisualTraceServiceFlow18Base } from "../flow-18/analysis-visual-trace-flow-18.base";

export abstract class AnalysisVisualTraceServiceFlow19Base extends AnalysisVisualTraceServiceFlow18Base {
  protected targetTitle(target: AnalysisVisualTraceTarget): string {
      if (target.kind === "tracker") return "Tracker task";
      if (target.kind === "tracker_attachment") return "Tracker attachment";
      if (target.kind === "documentation") return "Documentation";
      if (target.kind === "wiki") return "Wiki";
      if (target.kind === "tms") return "TMS";
      if (target.kind === "figma") return "Figma MCP";
      if (target.kind === "miro") return "Miro MCP";
      if (target.kind === "vlm") return "Visual Language Model";
      if (target.kind === "mcp") return "MCP server";
      return "Agent step";
    }
  protected targetKindLabel(kind: AnalysisVisualTraceTarget["kind"]): string {
      if (kind === "tracker") return "Тип: задача Tracker";
      if (kind === "tracker_attachment") return "Тип: вложение Tracker";
      if (kind === "documentation") return "Тип: документация";
      if (kind === "wiki") return "Тип: Wiki";
      if (kind === "tms") return "Тип: TMS MCP";
      if (kind === "figma") return "Тип: Figma MCP";
      if (kind === "miro") return "Тип: Miro MCP";
      if (kind === "vlm") return "Тип: VLM";
      if (kind === "mcp") return "Тип: MCP server";
      return "Тип: агентский шаг";
    }
  protected traceHtml(title: string, message: string, options: Readonly<{ subtitle?: string | null; details?: readonly string[]; }> = {}): string { const details = options.details ?? []; return `<!doctype html> <html lang="ru"> <head> <meta charset="utf-8" /> <meta name="viewport" content="width=device-width, initial-scale=1" /> <style> :root { color-scheme: dark; --bg: #0b1020; --panel: #121a2d; --panel-2: #172033; --line: rgba(255, 255, 255, 0.12); --text: #f8fafc; --muted: #a8b3c7; --brand: #9fd36f; --blue: #7aa7ff; } * { box-sizing: border-box; } body { margin: 0; font: 15px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: radial-gradient(circle at 18% 18%, rgba(159, 211, 111, 0.22), transparent 34%), radial-gradient(circle at 84% 22%, rgba(122, 167, 255, 0.18), transparent 36%), linear-gradient(145deg, #090d19 0%, var(--bg) 58%, #101827 100%); color: var(--text); } main { min-height: 100vh; display: grid; place-items: center; padding: 44px; } section { width: min(860px, 100%); border: 1px solid var(--line); border-radius: 18px; padding: 28px; background: rgba(18, 26, 45, 0.88); box-shadow: 0 28px 80px rgba(0, 0, 0, 0.34); backdrop-filter: blur(12px); } .eyebrow { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 18px; color: var(--muted); font-size: 12px; font-weight: 700; text-transform: uppercase; } .dot { width: 9px; height: 9px; border-radius: 999px; background: var(--brand); box-shadow: 0 0 0 6px rgba(159, 211, 111, 0.12); } h1 { margin: 0; font-size: clamp(22px, 3vw, 34px); line-height: 1.16; letter-spacing: 0; } p { margin: 14px 0 0; color: #dce5f5; font-size: clamp(16px, 2vw, 21px); line-height: 1.42; } .subtitle { margin-top: 16px; color: var(--muted); font-size: 14px; } ul { display: grid; gap: 8px; margin: 24px 0 0; padding: 0; list-style: none; } li { overflow: hidden; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: rgba(23, 32, 51, 0.84); color: #c9d5e8; text-overflow: ellipsis; white-space: nowrap; } .rail { display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; margin-top: 24px; } .rail span { height: 5px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); } .rail span:nth-child(-n + 3) { background: var(--brand); } .rail span:nth-child(4) { background: var(--blue); } </style> </head> <body> <main> <section> <div class="eyebrow"><span class="dot"></span><span>SOVA Visual Trace</span></div> <h1>${this.escapeHtml(title)}</h1> <p>${this.escapeHtml(message)}</p> ${options.subtitle ? `<div class="subtitle">${this.escapeHtml(options.subtitle)}</div>` : ""} ${details.length > 0 ? `<ul>${details .map((detail) => `<li>${this.escapeHtml(detail)}</li>`) .join("")}</ul>` : ""} <div class="rail" aria-hidden="true"> <span></span><span></span><span></span><span></span> <span></span><span></span><span></span><span></span> </div> </section> </main> </body> </html>`; }
  protected escapeHtml(value: string): string {
      return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }
}
