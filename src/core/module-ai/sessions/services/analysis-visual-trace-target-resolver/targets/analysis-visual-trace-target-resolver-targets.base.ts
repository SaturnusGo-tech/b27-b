import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type {
  AnalysisVisualTraceProgressEvent,
  AnalysisVisualTraceTarget,
} from "../../../types/analysis-visual-trace/analysis-visual-trace.types";
import { AnalysisVisualTraceTargetResolverServiceRuntimeBase } from "../runtime/analysis-visual-trace-target-resolver-runtime.base";

export abstract class AnalysisVisualTraceTargetResolverServiceTargetsBase extends AnalysisVisualTraceTargetResolverServiceRuntimeBase {
  resolve(event: AnalysisVisualTraceProgressEvent): AnalysisVisualTraceTarget | null {
      const payload = event.payload ?? {};
      if (this.booleanValue(payload.visualTraceFocusDisabled)) {
        return null;
      }
      const taskKey = this.stringValue(payload.taskKey);
      const sourceType = this.stringValue(payload.sourceType);
      const sourceId = this.stringValue(payload.sourceId);
      const documentationUrl = this.stringValue(payload.documentationUrl);
      const toolName = this.stringValue(payload.toolName);
      const rootKey = this.stringValue(payload.rootKey);
  
      if (sourceType === "tracker" && taskKey) {
        return {
          kind: "tracker",
          url: this.trackerTaskUrl(taskKey),
          action: event.message,
          taskKey,
          sourceId,
          sequence: event.sequence,
          needsTrackerApiAuth: true,
        };
      }
  
      if (sourceType === "documentation") {
        const url = documentationUrl ?? this.documentationUrl(sourceId);
  
        return {
          kind: "documentation",
          url,
          action: event.message,
          taskKey,
          sourceId,
          sequence: event.sequence,
          needsTrackerApiAuth: Boolean(url && this.isTrackerApiUrl(url)),
        };
      }
  
      if (event.eventType.startsWith("agent_")) {
        return this.agentTarget(event, toolName, taskKey ?? rootKey, sourceId);
      }
  
      return {
        kind: "agent",
        url: null,
        action: this.genericAction(event),
        taskKey,
        sourceId,
        sequence: event.sequence,
        needsTrackerApiAuth: false,
      };
    }
  protected trackerTaskUrl(taskKey: string): string {
      const base = this.config.visualTrace.trackerWebBaseUrl.replace(/\/+$/, "");
      return `${base}/${encodeURIComponent(taskKey.toUpperCase())}`;
    }
  protected documentationUrl(sourceId: string | null): string | null {
      if (!sourceId) return null;
      const match = /^doc:[^:]+:attachment:(?<id>.+)$/i.exec(sourceId);
      const attachmentId = match?.groups?.id?.trim();
      if (!attachmentId) return null;
  
      const base = this.config.trackerApiBaseUrl.replace(/\/+$/, "");
      return `${base}/attachments/${encodeURIComponent(attachmentId)}`;
    }
  protected isTrackerApiUrl(rawUrl: string): boolean {
      const base = this.config.trackerApiBaseUrl.replace(/\/+$/, "");
      return rawUrl.startsWith(`${base}/`) || rawUrl === base;
    }
  protected stringValue(value: unknown): string | null {
      return typeof value === "string" && value.trim() ? value.trim() : null;
    }
  protected booleanValue(value: unknown): boolean {
      return value === true;
    }
  protected agentAction(message: string, toolName: string | null): string {
      return toolName ? `${message}: ${toolName}` : message;
    }
}
