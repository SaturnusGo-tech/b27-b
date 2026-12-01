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
import { AnalysisVisualTraceServiceFlow16Base } from "../flow-16/analysis-visual-trace-flow-16.base";

export abstract class AnalysisVisualTraceServiceFlow17Base extends AnalysisVisualTraceServiceFlow16Base {
  protected browserStartHint(errorCode: string): string | null {
      if (errorCode === "VISUAL_TRACE_CHROMIUM_NOT_FOUND") {
        return "Install Chromium or set VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH";
      }
      if (errorCode === "VISUAL_TRACE_PROFILE_LOCKED") {
        return "Close the running browser for this robot profile or point VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR at another dedicated robot profile";
      }
      if (errorCode === "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_REQUIRED") {
        return "Set VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR to a dedicated Sova robot profile or set VISUAL_TRACE_STORAGE_STATE_PATH to a robot storage-state file";
      }
      if (errorCode === "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_NOT_PREPARED") {
        return "Login to the dedicated Chromium profile as robot-sova-agent and create the .sova-browser-actor marker";
      }
      if (errorCode === "VISUAL_TRACE_PERSONAL_BROWSER_PROFILE_BLOCKED") {
        return "Do not use a personal Chromium profile. Set VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR to the robot profile";
      }
      if (errorCode === "VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED") {
        return "Robot browser session expired. Refresh the dedicated robot browser profile outside the user visual trace";
      }
      if (errorCode === "VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_FAILED") {
        return "Robot browser health-check failed. Check corporate network, Chromium profile and VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_URL";
      }
  
      return null;
    }
}
