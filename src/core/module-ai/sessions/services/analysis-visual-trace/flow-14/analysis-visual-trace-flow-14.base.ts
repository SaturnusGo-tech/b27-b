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
import { AnalysisVisualTraceServiceFlow13Base } from "../flow-13/analysis-visual-trace-flow-13.base";

export abstract class AnalysisVisualTraceServiceFlow14Base extends AnalysisVisualTraceServiceFlow13Base {
  protected async closeRuntime(
      runtime: AnalysisVisualTraceRuntime,
      markStopped: boolean,
    ): Promise<void> {
      if (runtime.timer) {
        clearInterval(runtime.timer);
        runtime.timer = null;
      }
  
      // In attached mode the page/context/browser belong to the agent browser
      // session service; the streamer must never close them.
      if (runtime.mode !== "attached") {
        await runtime.context?.close().catch(() => undefined);
        await runtime.browser?.close().catch(() => undefined);
        runtime.context = null;
        runtime.browser = null;
      }
      runtime.page = null;
      runtime.lastOpenedUrl = null;
      runtime.lastNavigatedAt = null;
      runtime.lastCaptureFingerprint = null;
  
      if (markStopped) {
        this.updateSnapshot(runtime, {
          state: "stopped",
          running: false,
          currentAction: "Visual trace остановлен",
        });
      }
    }
  protected streamBrowserState(
      snapshot: AnalysisVisualTraceSnapshot,
    ): AnalysisVisualTraceStreamRuntimeMetadata["browserState"] {
      if (snapshot.state === "starting") return "starting";
      if (snapshot.state === "running") return "live";
      if (snapshot.state === "finishing") return "finalizing";
      if (snapshot.state === "stopped") return "closed";
      if (snapshot.state === "error") return "error";
      if (snapshot.state === "disabled") return "closed";
      return "closed";
    }
}
