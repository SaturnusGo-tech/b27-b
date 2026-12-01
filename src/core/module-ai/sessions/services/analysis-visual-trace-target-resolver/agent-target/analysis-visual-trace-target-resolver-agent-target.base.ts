import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type {
  AnalysisVisualTraceProgressEvent,
  AnalysisVisualTraceTarget,
} from "../../../types/analysis-visual-trace/analysis-visual-trace.types";
import { AnalysisVisualTraceTargetResolverServiceTargetsBase } from "../targets/analysis-visual-trace-target-resolver-targets.base";

export abstract class AnalysisVisualTraceTargetResolverServiceAgentTargetBase extends AnalysisVisualTraceTargetResolverServiceTargetsBase {
  protected agentTarget(
      event: AnalysisVisualTraceProgressEvent,
      toolName: string | null,
      taskKey: string | null,
      sourceId: string | null,
    ): AnalysisVisualTraceTarget {
      const normalized = (toolName ?? "").toLowerCase();
      const payload = event.payload ?? {};
  
      if (
        normalized === "tracker_result_task_publication" ||
        normalized === "tracker_mcp_result_task_publication" ||
        normalized === "tracker_mcp_issue_reader"
      ) {
        return {
          kind: "tracker",
          url: taskKey ? this.trackerTaskUrl(taskKey) : null,
          action: this.agentSurfaceAction(
            normalized.startsWith("tracker_mcp_") ? "Tracker MCP" : "Tracker",
            event,
            toolName,
          ),
          taskKey,
          sourceId,
          sequence: event.sequence,
          needsTrackerApiAuth: true,
        };
      }
  
      if (
        normalized === "wiki_documentation_publication" ||
        normalized === "wiki_mcp_documentation_publication" ||
        normalized === "wiki_mcp_page_reader"
      ) {
        return {
          kind: "wiki",
          url: this.surfaceUrl(
            this.stringValue(payload.wikiUrl) ??
              this.stringValue(payload.documentationUrl) ??
              this.config.visualTrace.wikiWebBaseUrl,
          ),
          action: this.agentSurfaceAction(
            normalized.startsWith("wiki_mcp_") ? "Wiki MCP" : "Wiki",
            event,
            toolName,
          ),
          taskKey,
          sourceId,
          sequence: event.sequence,
          needsTrackerApiAuth: false,
        };
      }
  
      if (
        normalized === "tms_test_cases_publication" ||
        normalized === "tms_mcp_test_cases_publication" ||
        normalized === "tms_mcp_test_cases_reader" ||
        normalized === "tms_test_cases_knowledge_profile"
      ) {
        return {
          kind: "tms",
          url: this.surfaceUrl(
            this.stringValue(payload.tmsWebUrl) ??
              this.config.visualTrace.tmsWebBaseUrl,
          ),
          action: this.agentSurfaceAction("TMS MCP", event, toolName),
          taskKey,
          sourceId,
          sequence: event.sequence,
          needsTrackerApiAuth: false,
        };
      }
  
      if (normalized.includes("figma")) {
        return this.mcpTarget("figma", "Figma MCP", event, toolName, taskKey, sourceId);
      }
  
      if (normalized.includes("miro")) {
        return this.mcpTarget("miro", "Miro MCP", event, toolName, taskKey, sourceId);
      }
  
      if (normalized.includes("vlm") || normalized.includes("visual_language")) {
        return this.mcpTarget("vlm", "VLM", event, toolName, taskKey, sourceId);
      }
  
      if (normalized.includes("mcp")) {
        return this.mcpTarget("mcp", "MCP server", event, toolName, taskKey, sourceId);
      }
  
      return {
        kind: "agent",
        url: null,
        action: this.agentAction(event.message, toolName),
        taskKey,
        sourceId,
        sequence: event.sequence,
        needsTrackerApiAuth: false,
      };
    }
}
