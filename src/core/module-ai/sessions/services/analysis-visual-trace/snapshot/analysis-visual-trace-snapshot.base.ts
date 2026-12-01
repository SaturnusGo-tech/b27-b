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
import { AnalysisVisualTraceServiceRuntimeBase } from "../runtime/analysis-visual-trace-runtime.base";

export abstract class AnalysisVisualTraceServiceSnapshotBase extends AnalysisVisualTraceServiceRuntimeBase {
  getSnapshot(sessionId: string): AnalysisVisualTraceSnapshot {
      if (!this.config.visualTrace.enabled) {
        return this.disabledSnapshot(sessionId);
      }
  
      return this.sessions.get(sessionId)?.snapshot ?? this.idleSnapshot(sessionId);
    }
  async start(sessionId: string): Promise<AnalysisVisualTraceSnapshot> { if (!this.config.visualTrace.enabled) { return this.disabledSnapshot(sessionId); } const existing = this.sessions.get(sessionId); if (existing?.snapshot.running) { return existing.snapshot; } const runtime = existing ?? this.createRuntime(sessionId); this.sessions.set(sessionId, runtime); this.updateSnapshot(runtime, { state: "starting", running: false, errorCode: null, errorMessage: null, }); try { const live = this.agentBrowser.getState(sessionId); if (live) { runtime.mode = "attached"; runtime.browser = null; runtime.context = null; runtime.page = live.page; } else if (this.sharesAgentProfile()) { runtime.mode = "waiting"; runtime.browser = null; runtime.context = null; runtime.page = null; } else { runtime.mode = "replay"; const { browser, context, page } = await this.launcher.launch(); page.setDefaultNavigationTimeout(this.config.visualTrace.navigationTimeoutMs); page.setDefaultTimeout(this.config.visualTrace.screenshotTimeoutMs); runtime.browser = browser; runtime.context = context; runtime.page = page; } this.logger.info("Analysis visual trace started", { module: "core/module-ai/sessions", operation: "visual_trace_start", sessionId, mode: runtime.mode, sharesAgentProfile: this.sharesAgentProfile(), minPageDwellMs: this.config.visualTrace.minPageDwellMs, renderSettleMs: this.config.visualTrace.renderSettleMs, tickIntervalMs: this.visualTraceTickIntervalMs(), }); this.updateSnapshot(runtime, { state: "running", running: true, currentAction: runtime.mode === "waiting" ? "SOVA готовит первый кадр браузера" : "Visual trace запущен, ожидаю первое действие агента", }); if (runtime.mode === "replay") { await this.renderIdlePage(runtime); await this.capture(runtime); } else if (runtime.mode === "attached") { this.updateSnapshot(runtime, { frameUrl: null, frameUpdatedAt: null, }); } this.schedule(sessionId, runtime); void this.poll(sessionId, runtime); } catch (error) { const errorMessage = this.safeErrorMessage(error); const errorCode = this.launcher.classifyStartError(errorMessage); await this.closeRuntime(runtime, false); this.updateSnapshot(runtime, { state: "error", running: false, errorCode, errorMessage, }); this.logger.warn("Analysis visual trace failed to start", { module: "core/module-ai/sessions", operation: "visual_trace_start", sessionId, code: errorCode, errorMessage, browserInstallHint: this.browserStartHint(errorCode), browserActor: this.config.visualTrace.browserActor, hasStorageStatePath: Boolean(this.config.visualTrace.storageStatePath), hasChromiumUserDataDir: Boolean(this.config.visualTrace.chromiumUserDataDir), hasRobotBrowserUserDataDir: Boolean(this.config.visualTrace.robotBrowserUserDataDir), hasLegacyChromiumUserDataDir: Boolean(this.config.visualTrace.legacyChromiumUserDataDir), allowLegacyBrowserProfile: this.config.visualTrace.allowLegacyBrowserProfile, robotBrowserProfileMarkerRequired: this.config.visualTrace.robotBrowserProfileMarkerRequired, robotBrowserHealthcheckEnabled: this.config.visualTrace.robotBrowserHealthcheckEnabled, robotBrowserHealthcheckUrl: this.config.visualTrace.robotBrowserHealthcheckUrl, robotBrowserSessionExpiredIsFatal: this.config.visualTrace.robotBrowserSessionExpiredIsFatal, }); } return runtime.snapshot; }
  async stop(sessionId: string): Promise<AnalysisVisualTraceSnapshot> {
      const runtime = this.sessions.get(sessionId);
      if (!runtime) {
        return this.getSnapshot(sessionId);
      }
  
      await this.closeRuntime(runtime, true);
      return runtime.snapshot;
    }
  getFrame(sessionId: string): AnalysisVisualTraceFrame | null {
      return this.sessions.get(sessionId)?.frame ?? null;
    }
  getStreamTarget(sessionId: string): AnalysisVisualTraceStreamTarget | null {
      const runtime = this.sessions.get(sessionId);
      if (!runtime?.snapshot.running) return null;
  
      if (runtime.page && !runtime.page.isClosed()) {
        return { page: runtime.page };
      }
  
      const live = this.agentBrowser.getState(sessionId);
      if (!live || live.page.isClosed()) return null;
  
      runtime.mode = "attached";
      runtime.page = live.page;
      return { page: live.page };
    }
}
