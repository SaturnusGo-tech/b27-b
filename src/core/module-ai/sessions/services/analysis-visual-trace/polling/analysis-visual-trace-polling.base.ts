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
import { AnalysisVisualTraceServiceStreamBase } from "../stream/analysis-visual-trace-stream.base";

export abstract class AnalysisVisualTraceServicePollingBase extends AnalysisVisualTraceServiceStreamBase {
  /**
     * Attached mode observes the agent-owned live page through the stream service.
     * This poller only updates metadata/status and deliberately avoids DOM
     * mutation or screenshot contention on the live Tracker/Wiki page.
     */
    protected async pollAttached(
      sessionId: string,
      runtime: AnalysisVisualTraceRuntime,
    ): Promise<boolean> {
      const live = this.agentBrowser.getState(sessionId);
      if (!live || live.page.isClosed()) return false;
  
      runtime.page = live.page;
      this.updateSnapshot(runtime, {
        currentAction: live.currentAction ?? runtime.snapshot.currentAction,
        currentUrl: live.currentUrl,
        currentTaskKey: live.currentTaskKey,
      });
  
      // The agent owns this page. While it is mid-action (navigate/scroll/read)
      // we must NOT contend for it with a screenshot/overlay — skip the tick and
      // keep the last frame. Any transient failure here returns true (stay
      // attached, retry next tick); it must never tear the stream down.
      if (this.agentBrowser.isBusy(sessionId)) return true;
  
      try {
        this.updateSnapshot(runtime, { currentTitle: await this.safeTitle(live.page) });
        // Live visual trace frames are delivered through CDP screencast. Do not
        // mutate the Tracker/Wiki DOM and do not contend for the agent page with
        // periodic page.screenshot() calls in attached mode.
        this.updateSnapshot(runtime, {
          frameUrl: null,
          frameUpdatedAt: null,
        });
      } catch {
        // Transient contention with the agent on the shared page; retry next tick.
      }
      return true;
    }
}
