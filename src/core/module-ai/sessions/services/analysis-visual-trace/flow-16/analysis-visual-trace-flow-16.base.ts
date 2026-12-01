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
import { AnalysisVisualTraceServiceFlow15Base } from "../flow-15/analysis-visual-trace-flow-15.base";

export abstract class AnalysisVisualTraceServiceFlow16Base extends AnalysisVisualTraceServiceFlow15Base {
  protected captureFingerprint(runtime: AnalysisVisualTraceRuntime): string {
      const snapshot = runtime.snapshot;
  
      return [
        runtime.mode,
        snapshot.sequence,
        snapshot.currentUrl,
        snapshot.currentTitle,
        snapshot.currentAction,
        snapshot.currentTaskKey,
      ]
        .map((value) => value ?? "")
        .join("\u001f");
    }
  protected async safeTitle(page: import("playwright").Page): Promise<string | null> {
      try {
        const title = await page.title();
        return title.trim() || null;
      } catch {
        return null;
      }
    }
  protected safeErrorMessage(error: unknown): string {
      if (!(error instanceof Error) || !error.message.trim()) {
        return "Visual trace operation failed";
      }
  
      return error.message
        .replace(/\s+/g, " ")
        .replace(/OAuth\s+\S+/gi, "OAuth [REDACTED]")
        .replace(/Authorization:\s*\S+/gi, "Authorization: [REDACTED]")
        .slice(0, 500);
    }
}
