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
import { AnalysisVisualTraceServiceRenderBase } from "../render/analysis-visual-trace-render.base";

export abstract class AnalysisVisualTraceServiceEventsBase extends AnalysisVisualTraceServiceRenderBase {
  protected async stopIfTerminalReached(
      sessionId: string,
      runtime: AnalysisVisualTraceRuntime,
    ): Promise<boolean> {
      let cursor = Math.max(runtime.snapshot.sequence, runtime.lastTerminalScanSequence);
      const batchSize = this.config.visualTrace.replayBatchSize;
  
      for (let scannedBatches = 0; scannedBatches < 20; scannedBatches += 1) {
        const events = await this.events.listAfterLimit(sessionId, cursor, batchSize);
        if (events.length === 0) return false;
  
        const terminal = events.find((event) => this.isTerminalEvent(event));
        if (terminal) {
          this.updateSnapshot(runtime, {
            sequence: terminal.sequence,
            currentAction: this.terminalAction(terminal),
            currentTaskKey: null,
          });
          runtime.lastTerminalScanSequence = terminal.sequence;
          await this.closeAfterTerminal(sessionId, runtime, terminal);
          return true;
        }
  
        cursor = events[events.length - 1]?.sequence ?? cursor;
        runtime.lastTerminalScanSequence = cursor;
        if (events.length < batchSize) return false;
      }
  
      return false;
    }
  protected async closeAfterTerminal(
      sessionId: string,
      runtime: AnalysisVisualTraceRuntime,
      event: AnalysisVisualTraceProgressEvent,
    ): Promise<void> {
      await this.agentBrowser.close(sessionId).catch(() => undefined);
      await this.closeRuntime(runtime, true);
      this.updateSnapshot(runtime, {
        currentAction: this.closedTerminalAction(event),
        currentTaskKey: null,
      });
    }
}
