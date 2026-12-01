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
import { AnalysisVisualTraceServiceLifecycleBase } from "../lifecycle/analysis-visual-trace-lifecycle.base";

export abstract class AnalysisVisualTraceServiceErrorsBase extends AnalysisVisualTraceServiceLifecycleBase {
  protected visualTraceTickIntervalMs(): number {
      return Math.max(
        180,
        Math.min(
          this.config.visualTrace.pollIntervalMs,
          this.config.visualTrace.replayFrameMs,
          this.config.visualTrace.liveFrameMs,
        ),
      );
    }
  protected async installOverlay(page: import("playwright").Page, overlay: VisualTraceOverlayInput): Promise<void> { await page.evaluate((input) => { const existing = document.getElementById("__sova_visual_trace_overlay__"); existing?.remove(); const host = window.location.hostname; const product = host.includes("tracker") ? "Tracker" : host.includes("wiki") ? "Wiki" : host.includes("test") ? "TMS" : host || "Документ"; const icon = Array.from(document.querySelectorAll<HTMLLinkElement>("link[rel~='icon'], link[rel='shortcut icon']")) .map((item) => item.href) .find((href) => href.trim().length > 0); const overlay = document.createElement("section"); overlay.id = "__sova_visual_trace_overlay__"; overlay.setAttribute("aria-label", "SOVA visual trace action"); overlay.style.position = "fixed"; overlay.style.right = "18px"; overlay.style.top = "18px"; overlay.style.zIndex = "2147483647"; overlay.style.boxSizing = "border-box"; overlay.style.width = "min(520px, calc(100vw - 36px))"; overlay.style.padding = "12px 14px"; overlay.style.border = "1px solid rgba(20, 32, 54, 0.12)"; overlay.style.borderRadius = "12px"; overlay.style.background = "rgba(255, 255, 255, 0.96)"; overlay.style.boxShadow = "0 14px 36px rgba(18, 28, 46, 0.18)"; overlay.style.color = "#1f2329"; overlay.style.font = "14px/1.45 system-ui, -apple-system, BlinkMacSystemFont, sans-serif"; overlay.style.backdropFilter = "blur(10px)"; overlay.style.pointerEvents = "none"; const header = document.createElement("div"); header.style.display = "flex"; header.style.alignItems = "center"; header.style.gap = "8px"; header.style.minWidth = "0"; const badge = document.createElement("span"); badge.style.display = "inline-flex"; badge.style.alignItems = "center"; badge.style.justifyContent = "center"; badge.style.flex = "0 0 auto"; badge.style.width = "22px"; badge.style.height = "22px"; badge.style.border = "1px solid rgba(20, 32, 54, 0.12)"; badge.style.borderRadius = "7px"; badge.style.background = "#fff"; badge.style.overflow = "hidden"; if (icon) { const image = document.createElement("img"); image.src = icon; image.alt = product; image.style.width = "16px"; image.style.height = "16px"; image.style.objectFit = "contain"; badge.appendChild(image); } else { badge.textContent = product.slice(0, 1).toUpperCase(); badge.style.fontSize = "12px"; badge.style.fontWeight = "700"; badge.style.color = "#306ce3"; } const title = document.createElement("div"); title.style.minWidth = "0"; title.style.overflow = "hidden"; title.style.textOverflow = "ellipsis"; title.style.whiteSpace = "nowrap"; title.style.fontSize = "12px"; title.style.fontWeight = "700"; title.style.letterSpacing = "0"; title.style.color = "rgba(31, 35, 41, 0.72)"; title.textContent = `SOVA agent · ${product}`; const action = document.createElement("div"); action.style.marginTop = "6px"; action.style.fontSize = "16px"; action.style.fontWeight = "650"; action.style.letterSpacing = "0"; action.style.color = "#1f2329"; action.textContent = input.action; const meta = document.createElement("div"); meta.style.display = "flex"; meta.style.gap = "10px"; meta.style.marginTop = "8px"; meta.style.color = "rgba(31, 35, 41, 0.62)"; meta.style.fontSize = "12px"; meta.style.whiteSpace = "nowrap"; meta.style.overflow = "hidden"; meta.style.textOverflow = "ellipsis"; meta.textContent = [ input.taskKey ? `Tracker: ${input.taskKey}` : null, `event #${input.sequence}`, ].filter(Boolean).join(" · "); header.append(badge, title); overlay.append(header, action, meta); document.body.appendChild(overlay); }, { action: overlay.action, taskKey: overlay.taskKey, sequence: overlay.sequence, }).catch(() => undefined); }
}
