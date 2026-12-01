import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type {
  AnalysisVisualTraceProgressEvent,
  AnalysisVisualTraceTarget,
} from "../../../types/analysis-visual-trace/analysis-visual-trace.types";
export abstract class AnalysisVisualTraceTargetResolverServiceRuntimeBase {
  protected abstract readonly config: AppConfigService;
  abstract resolve(event: AnalysisVisualTraceProgressEvent): AnalysisVisualTraceTarget | null;
  protected abstract trackerTaskUrl(taskKey: string): string;
  protected abstract documentationUrl(sourceId: string | null): string | null;
  protected abstract isTrackerApiUrl(rawUrl: string): boolean;
  protected abstract stringValue(value: unknown): string | null;
  protected abstract agentAction(message: string, toolName: string | null): string;
  protected abstract agentTarget(
      event: AnalysisVisualTraceProgressEvent,
      toolName: string | null,
      taskKey: string | null,
      sourceId: string | null,
    ): AnalysisVisualTraceTarget;
  protected abstract mcpTarget(
      kind: Extract<
        AnalysisVisualTraceTarget["kind"],
        "figma" | "miro" | "vlm" | "mcp"
      >,
      label: string,
      event: AnalysisVisualTraceProgressEvent,
      toolName: string | null,
      taskKey: string | null,
      sourceId: string | null,
    ): AnalysisVisualTraceTarget;
  protected abstract defaultUrlForKind(kind: AnalysisVisualTraceTarget["kind"]): string | null;
  protected abstract surfaceUrl(url: string | null): string | null;
  protected abstract agentSurfaceAction(
      surface: string,
      event: AnalysisVisualTraceProgressEvent,
      toolName: string | null,
    ): string;
  protected abstract genericAction(event: AnalysisVisualTraceProgressEvent): string;
}
