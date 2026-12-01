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
import { AnalysisVisualTraceServiceStartBase } from "../start/analysis-visual-trace-start.base";

export abstract class AnalysisVisualTraceServiceStreamBase extends AnalysisVisualTraceServiceStartBase {
  protected schedule(sessionId: string, runtime: AnalysisVisualTraceRuntime): void {
      if (runtime.timer) {
        clearInterval(runtime.timer);
      }
  
      runtime.timer = setInterval(() => {
        void this.poll(sessionId, runtime);
      }, this.visualTraceTickIntervalMs());
    }
  protected async poll(
      sessionId: string,
      runtime: AnalysisVisualTraceRuntime,
    ): Promise<void> {
      if (!runtime.snapshot.running || runtime.isPolling) return;
      runtime.isPolling = true;
      try {
        if (runtime.mode === "waiting") {
          const consumed = await this.consumeNextLiveProgressEvent(sessionId, runtime);
          const live = this.agentBrowser.getState(sessionId);
          if (live) {
            runtime.mode = "attached";
            runtime.page = live.page;
            if (runtime.snapshot.state === "finishing") {
              this.updateSnapshot(runtime, { state: "running", running: true });
            }
          }
          if (consumed || !live) return;
        }
  
        if (runtime.mode === "attached") {
          const handled = await this.pollAttached(sessionId, runtime);
          const consumed = await this.consumeNextLiveProgressEvent(sessionId, runtime);
          if (!consumed && handled) {
            await this.paintLiveAgentOverlay(runtime);
          }
          if (consumed || handled) return;
          runtime.page = null;
          runtime.browser = null;
          runtime.context = null;
          runtime.lastOpenedUrl = null;
          runtime.lastNavigatedAt = null;
          if (this.sharesAgentProfile()) {
            runtime.mode = "waiting";
            this.updateSnapshot(runtime, {
              state: "finishing",
              running: true,
              currentAction: "Sova завершает анализ и готовит требования",
            });
            return;
          }
          runtime.mode = "replay";
          try {
            const { browser, context, page } = await this.launcher.launch();
            page.setDefaultNavigationTimeout(this.config.visualTrace.navigationTimeoutMs);
            page.setDefaultTimeout(this.config.visualTrace.screenshotTimeoutMs);
            runtime.browser = browser;
            runtime.context = context;
            runtime.page = page;
            await this.renderIdlePage(runtime);
          } catch (error) {
            this.updateSnapshot(runtime, {
              state: "error",
              running: false,
              errorCode: this.launcher.classifyStartError(this.safeErrorMessage(error)),
              errorMessage: this.safeErrorMessage(error),
            });
            await this.closeRuntime(runtime, false);
            return;
          }
        }
  
        const events = await this.events.listAfterLimit(
          sessionId,
          runtime.snapshot.sequence,
          this.config.visualTrace.replayBatchSize,
        );
        if (events.length === 0) return;
        for (const event of events) {
          if (this.isTerminalEvent(event)) {
            this.updateSnapshot(runtime, {
              sequence: event.sequence,
              currentAction: this.terminalAction(event),
              currentTaskKey: null,
            });
            await this.closeAfterTerminal(sessionId, runtime, event);
            return;
          }
          const target = this.targets.resolve(event);
          if (this.isArtifactGenerationEvent(event, target)) {
            this.updateSnapshot(runtime, {
              state: "finishing",
              running: true,
              sequence: event.sequence,
              currentAction: this.artifactGenerationAction(event, target?.action),
              currentTaskKey: target?.taskKey ?? this.progressEventTaskKey(event),
              currentUrl: null,
              currentTitle: null,
            });
            return;
          }
          if (!target) {
            this.updateSnapshot(runtime, {
              sequence: event.sequence,
              currentAction: this.progressEventAction(event),
              currentTaskKey: this.progressEventTaskKey(event),
            });
            return;
          }
          if (this.isDwellBlocked(runtime, target)) {
            await this.refreshCurrentPage(runtime);
            return;
          }
          this.updateSnapshot(runtime, { sequence: event.sequence });
          await this.applyTarget(runtime, target);
          return;
        }
      } catch (error) {
        this.updateSnapshot(runtime, {
          state: "error",
          running: false,
          errorCode: "VISUAL_TRACE_POLL_FAILED",
          errorMessage: this.safeErrorMessage(error),
        });
        await this.closeRuntime(runtime, false);
      } finally {
        runtime.isPolling = false;
      }
    }
  protected async consumeNextLiveProgressEvent(
      sessionId: string,
      runtime: AnalysisVisualTraceRuntime,
    ): Promise<boolean> {
      const events = await this.events.listAfterLimit(
        sessionId,
        runtime.snapshot.sequence,
        this.config.visualTrace.replayBatchSize,
      );
      for (const event of events) {
        if (this.isTerminalEvent(event)) {
          this.updateSnapshot(runtime, {
            sequence: event.sequence,
            currentAction: this.terminalAction(event),
            currentTaskKey: null,
          });
          await this.closeAfterTerminal(sessionId, runtime, event);
          return true;
        }
        const target = this.targets.resolve(event);
        const isFinalizing = this.isArtifactGenerationEvent(event, target);
        const action = target?.action ?? this.progressEventAction(event);
        const nextAction = isFinalizing
          ? this.artifactGenerationAction(event, action)
          : action;
        const taskKey = target?.taskKey ?? this.progressEventTaskKey(event);
        if (this.isDuplicateVisualAction(runtime, nextAction, taskKey)) {
          this.updateSnapshot(runtime, { sequence: event.sequence });
          continue;
        }
        this.updateSnapshot(runtime, {
          state: isFinalizing ? "finishing" : "running",
          running: true,
          sequence: event.sequence,
          currentAction: nextAction,
          currentTaskKey: taskKey,
          currentUrl: isFinalizing
            ? null
            : target?.url ?? runtime.snapshot.currentUrl,
          currentTitle: isFinalizing ? null : runtime.snapshot.currentTitle,
        });
        if (!isFinalizing) {
          await this.paintLiveAgentOverlay(runtime, true);
        }
        return true;
      }
      return events.length > 0;
    }
  protected isArtifactGenerationEvent(
      event: AnalysisVisualTraceProgressEvent,
      target: AnalysisVisualTraceTarget | null,
    ): boolean {
      if (target && target.kind !== "agent") return false;
      const stage = String(event.stage);
      const payload = event.payload ?? {};
      const toolName =
        typeof payload === "object" && payload !== null && "toolName" in payload
          ? String((payload as Record<string, unknown>).toolName ?? "")
              .trim()
              .toLowerCase()
          : "";
  
      return (
        stage === "requirements_review" ||
        stage === "test_cases_generation" ||
        toolName === "analysis_artifact_generation" ||
        toolName === "analysis_documentation_draft_generation"
      );
    }
  protected artifactGenerationAction(
      event: AnalysisVisualTraceProgressEvent,
      fallback?: string | null,
    ): string {
      const payload = event.payload ?? {};
      const record =
        typeof payload === "object" && payload !== null
          ? (payload as Record<string, unknown>)
          : {};
      const rootKey =
        typeof record.rootKey === "string" && record.rootKey.trim()
          ? ` для ${record.rootKey.trim()}`
          : "";
      const toolName =
        typeof record.toolName === "string" ? record.toolName.toLowerCase() : "";
      const mode = typeof record.mode === "string" ? record.mode : "";
  
      if (
        String(event.stage) === "test_cases_generation" ||
        mode === "test_cases_only"
      ) {
        return `Агент SOVA пишет тест-кейсы${rootKey}`;
      }
      if (toolName === "analysis_documentation_draft_generation") {
        return `Агент SOVA пишет Wiki-документацию${rootKey}`;
      }
      if (String(event.stage) === "requirements_review") {
        return `Агент SOVA формирует review требований${rootKey}`;
      }
      if (toolName === "analysis_artifact_generation") {
        return `Агент SOVA генерирует артефакты анализа${rootKey}`;
      }
  
      const normalized = fallback?.replace(/\s+/g, " ").trim();
      return normalized || `Агент SOVA готовит результат${rootKey}`;
    }
  protected isDuplicateVisualAction(
      runtime: AnalysisVisualTraceRuntime,
      action: string,
      taskKey: string | null,
    ): boolean {
      return (
        this.normalizeVisualAction(runtime.snapshot.currentAction) ===
          this.normalizeVisualAction(action) &&
        (runtime.snapshot.currentTaskKey ?? null) === (taskKey ?? null)
      );
    }
  protected normalizeVisualAction(action: string | null): string {
      return (action ?? "")
        .replace(/\bSOVA\b/gi, "")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
    }
  protected async paintLiveAgentOverlay(
      runtime: AnalysisVisualTraceRuntime,
      force = false,
    ): Promise<void> {
      if (!this.config.visualTrace.liveAgentOverlayEnabled) return;
      if (!runtime.page || runtime.page.isClosed()) return;
      const action = runtime.snapshot.currentAction?.trim();
      if (!action) return;
      const key = [
        runtime.snapshot.sequence,
        runtime.snapshot.currentTaskKey ?? "",
        action,
      ].join("\u001f");
      const state = runtime as AnalysisVisualTraceRuntime & {
        lastLiveAgentOverlayKey?: string;
      };
      if (!force && state.lastLiveAgentOverlayKey === key) return;
      state.lastLiveAgentOverlayKey = key;
      await this.installOverlay(runtime.page, {
        action,
        taskKey: runtime.snapshot.currentTaskKey,
        sequence: runtime.snapshot.sequence,
      });
    }
  protected progressEventAction(event: AnalysisVisualTraceProgressEvent): string {
      const message = event.message?.replace(/\s+/g, " ").trim();
      if (message) return message;
      if (event.eventType === "agent_step_started") return "Агент начал следующий шаг";
      if (event.eventType === "agent_step_completed") return "Агент завершил шаг";
      if (event.eventType === "source_read_started") return "Агент читает источник";
      if (event.eventType === "source_read_completed") return "Агент добавил источник в контекст";
      return "Агент обновил ход анализа";
    }
  protected progressEventTaskKey(event: AnalysisVisualTraceProgressEvent): string | null {
      const payload = event.payload;
      if (!payload || typeof payload !== "object") return null;
      const record = payload as Record<string, unknown>;
      if (record.visualTraceFocusDisabled === true) return null;
      for (const key of ["taskKey", "trackerKey", "rootKey", "trackerReference"]) {
        const value = record[key];
        if (typeof value === "string" && value.trim()) return value.trim();
      }
      return null;
    }
}
