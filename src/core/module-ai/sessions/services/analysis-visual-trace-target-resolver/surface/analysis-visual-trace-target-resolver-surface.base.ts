import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type {
  AnalysisVisualTraceProgressEvent,
  AnalysisVisualTraceTarget,
} from "../../../types/analysis-visual-trace/analysis-visual-trace.types";
import { AnalysisVisualTraceTargetResolverServiceAgentTargetBase } from "../agent-target/analysis-visual-trace-target-resolver-agent-target.base";

export abstract class AnalysisVisualTraceTargetResolverServiceSurfaceBase extends AnalysisVisualTraceTargetResolverServiceAgentTargetBase {
  protected mcpTarget(
      kind: Extract<
        AnalysisVisualTraceTarget["kind"],
        "figma" | "miro" | "vlm" | "mcp"
      >,
      label: string,
      event: AnalysisVisualTraceProgressEvent,
      toolName: string | null,
      taskKey: string | null,
      sourceId: string | null,
    ): AnalysisVisualTraceTarget {
      return {
        kind,
        url: this.surfaceUrl(this.defaultUrlForKind(kind)),
        action: this.agentSurfaceAction(label, event, toolName),
        taskKey,
        sourceId,
        sequence: event.sequence,
        needsTrackerApiAuth: false,
      };
    }
  protected defaultUrlForKind(kind: AnalysisVisualTraceTarget["kind"]): string | null {
      if (kind === "figma") return this.config.visualTrace.figmaWebBaseUrl;
      if (kind === "miro") return this.config.visualTrace.miroWebBaseUrl;
      if (kind === "vlm") return this.config.visualTrace.vlmWebBaseUrl;
      return null;
    }
  protected surfaceUrl(url: string | null): string | null {
      if (!url) return null;
      if (url === "about:blank") return null;
      return url;
    }
  protected agentSurfaceAction(
      surface: string,
      event: AnalysisVisualTraceProgressEvent,
      toolName: string | null,
    ): string {
      const decisionTitle = this.stringValue(event.payload?.agentDecisionTitle);
      const action = decisionTitle ?? this.agentAction(event.message, toolName);
      if (action.toLowerCase().startsWith(`${surface.toLowerCase()}:`)) {
        return action;
      }
      return `${surface}: ${action}`;
    }
  protected genericAction(event: AnalysisVisualTraceProgressEvent): string {
      if (event.eventType === "warning") return `Предупреждение: ${event.message}`;
      if (event.eventType === "stage_started") return `Начинаю этап: ${event.message}`;
      if (event.eventType === "stage_completed") return `Этап завершён: ${event.message}`;
      if (event.eventType === "analysis_scope_started") return `Начинаю scope: ${event.message}`;
      if (event.eventType === "analysis_scope_completed") return `Scope завершён: ${event.message}`;
      if (event.eventType === "session_completed") return `Анализ завершён: ${event.message}`;
      if (event.eventType === "session_failed") return `Анализ завершился ошибкой: ${event.message}`;
      if (event.eventType === "session_cancelled") return `Анализ отменён: ${event.message}`;
  
      return event.message;
    }
}
