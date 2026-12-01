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
import { AnalysisVisualTraceServiceFlow11Base } from "../flow-11/analysis-visual-trace-flow-11.base";

export abstract class AnalysisVisualTraceServiceFlow12Base extends AnalysisVisualTraceServiceFlow11Base {
  protected async renderActionPage(
      runtime: AnalysisVisualTraceRuntime,
      target: AnalysisVisualTraceTarget,
    ): Promise<void> {
      if (!runtime.page) return;
  
      await runtime.page.setContent(
        this.traceHtml(
          this.targetTitle(target),
          target.action,
          {
            subtitle: target.taskKey ? `Tracker: ${target.taskKey}` : null,
            details: [
              this.targetKindLabel(target.kind),
              target.sourceId ? `Источник: ${target.sourceId}` : null,
              target.url ? `URL: ${target.url}` : null,
              `Событие #${target.sequence}`,
            ].filter((detail): detail is string => Boolean(detail)),
          },
        ),
      );
      this.updateSnapshot(runtime, {
        currentUrl: target.url,
        currentTitle: this.targetTitle(target),
      });
    }
}
