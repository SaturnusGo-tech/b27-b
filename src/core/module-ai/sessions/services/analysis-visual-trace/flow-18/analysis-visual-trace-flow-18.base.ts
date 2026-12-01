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
import { AnalysisVisualTraceServiceFlow17Base } from "../flow-17/analysis-visual-trace-flow-17.base";

export abstract class AnalysisVisualTraceServiceFlow18Base extends AnalysisVisualTraceServiceFlow17Base {
  protected classifyStartError(errorMessage: string): string {
      const normalized = errorMessage.toLowerCase();
  
      if (normalized.includes("visual_trace_personal_browser_profile_blocked")) {
        return "VISUAL_TRACE_PERSONAL_BROWSER_PROFILE_BLOCKED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_profile_not_prepared")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_NOT_PREPARED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_profile_required")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_REQUIRED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_session_expired")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_healthcheck_failed")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_FAILED";
      }
  
      if (
        normalized.includes("chromium executable") ||
        normalized.includes("executable doesn't exist")
      ) {
        return "VISUAL_TRACE_CHROMIUM_NOT_FOUND";
      }
  
      if (
        normalized.includes("host system is missing dependencies") ||
        normalized.includes("missing dependencies")
      ) {
        return "VISUAL_TRACE_BROWSER_DEPENDENCIES_MISSING";
      }
  
      if (
        this.config.visualTrace.storageStatePath &&
        (normalized.includes("storage state") ||
          normalized.includes("enoent") ||
          normalized.includes("no such file"))
      ) {
        return "VISUAL_TRACE_STORAGE_STATE_NOT_FOUND";
      }
  
      return "VISUAL_TRACE_START_FAILED";
    }
}
