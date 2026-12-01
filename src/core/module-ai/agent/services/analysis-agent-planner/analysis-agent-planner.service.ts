import { Injectable, Optional } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { SovaAgentToolManifestService } from "../../../agent-tools/services/sova-agent-tool-manifest/sova-agent-tool-manifest.service";
import {
  ANALYSIS_AGENT_TOOL_ARTIFACT_GENERATION,
  ANALYSIS_AGENT_TOOL_CONTEXT_ACQUISITION,
  ANALYSIS_AGENT_TOOL_DOCUMENTATION_DRAFT,
  ANALYSIS_AGENT_TOOL_READINESS_VERIFICATION,
  ANALYSIS_AGENT_TOOL_TMS_TEST_CASES_PUBLICATION,
  ANALYSIS_AGENT_TOOL_TMS_MCP_TEST_CASES_PUBLICATION,
  ANALYSIS_AGENT_TOOL_TRACKER_BROWSER_WALKTHROUGH,
  ANALYSIS_AGENT_TOOL_TRACKER_MCP_PUBLICATION,
  ANALYSIS_AGENT_TOOL_TRACKER_PUBLICATION,
  ANALYSIS_AGENT_TOOL_VLM_VISUAL_READER,
  ANALYSIS_AGENT_TOOL_WIKI_PUBLICATION,
  ANALYSIS_AGENT_TOOL_WIKI_MCP_PUBLICATION,
} from "../../constants/analysis-agent-tools/analysis-agent-tools.constants";
import type {
  AnalysisAgentGoal,
  AnalysisAgentToolName,
  AnalysisAgentObservation,
  AnalysisAgentPlan,
  AnalysisAgentPlanStep,
} from "../../types/analysis-agent/analysis-agent.types";

@Injectable()
export class AnalysisAgentPlannerService {
  public constructor(
    @Optional() private readonly config?: AppConfigService,
    @Optional() private readonly manifestService?: SovaAgentToolManifestService,
    @Optional() private readonly logger?: StructuredLoggerService,
  ) {}

  createInitialPlan(goal: AnalysisAgentGoal): AnalysisAgentPlan {
    const steps: AnalysisAgentPlanStep[] = [
      {
        stepId: this.stepId(goal, "context"),
        order: 1,
        toolName: ANALYSIS_AGENT_TOOL_CONTEXT_ACQUISITION,
        actionKind: "read",
        safetyLevel: "safe",
        objective:
          "Collect task graph, comments, linked requirements and bound documentation before any model call.",
        required: true,
      },
    ];

    const vlmToolEnabled = this.vlmToolEnabled();
    this.logVlmPlanning(goal, vlmToolEnabled);
    if (vlmToolEnabled) {
      steps.push({
        stepId: this.stepId(goal, "vlm-visual-reader"),
        order: steps.length + 1,
        toolName: ANALYSIS_AGENT_TOOL_VLM_VISUAL_READER,
        actionKind: "read",
        safetyLevel: "safe",
        objective:
          "Analyze bounded image attachments and screenshots with the VLM boundary before artifact generation.",
        required: false,
      });
    }

    if (goal.browserActionsEnabled) {
      steps.push({
        stepId: this.stepId(goal, "tracker-browser-walkthrough"),
        order: steps.length + 1,
        toolName: ANALYSIS_AGENT_TOOL_TRACKER_BROWSER_WALKTHROUGH,
        actionKind: "read",
        safetyLevel: "safe",
        objective:
          "Open the root Tracker task in a real logged-in browser and visually walk through it so the visual trace streams real agent actions.",
        required: false,
      });
    }

    if (goal.populateTrackerTask) {
      steps.push({
        stepId: this.stepId(goal, "tracker-result-task"),
        order: steps.length + 1,
        toolName: this.mcpToolEnabled(
          "tracker",
          ANALYSIS_AGENT_TOOL_TRACKER_MCP_PUBLICATION,
        )
          ? ANALYSIS_AGENT_TOOL_TRACKER_MCP_PUBLICATION
          : ANALYSIS_AGENT_TOOL_TRACKER_PUBLICATION,
        actionKind: "write",
        safetyLevel: "restricted",
        objective:
          "Save a task report for this issue in the session owner’s workspace.",
        required: false,
      });
    }

    steps.push({
      stepId: this.stepId(goal, "artifacts"),
      order: steps.length + 1,
      toolName: ANALYSIS_AGENT_TOOL_ARTIFACT_GENERATION,
      actionKind: "generate",
      safetyLevel: "safe",
      objective:
        "Generate the requested review and/or test-case artifacts with the selected model family and template.",
      required: true,
    });

    if (goal.publishTestCasesToTms) {
      steps.push({
        stepId: this.stepId(goal, "tms-test-cases-publication"),
        order: steps.length + 1,
        toolName: this.mcpToolEnabled(
          "tms",
          ANALYSIS_AGENT_TOOL_TMS_MCP_TEST_CASES_PUBLICATION,
        )
          ? ANALYSIS_AGENT_TOOL_TMS_MCP_TEST_CASES_PUBLICATION
          : ANALYSIS_AGENT_TOOL_TMS_TEST_CASES_PUBLICATION,
        actionKind: "write",
        safetyLevel: "restricted",
        objective:
          "Save the generated test cases as a downloadable workspace export.",
        required: false,
      });
    }

    steps.push({
      stepId: this.stepId(goal, "documentation-draft"),
      order: steps.length + 1,
      toolName: ANALYSIS_AGENT_TOOL_DOCUMENTATION_DRAFT,
      actionKind: "generate",
      safetyLevel: "safe",
      objective:
        "Build a Wiki-ready documentation draft from source evidence, review findings and generated test cases.",
      required: true,
    });

    if (
      goal.wikiDocumentation.writeConsent &&
      goal.wikiDocumentation.mode !== "draft_only"
    ) {
      steps.push({
        stepId: this.stepId(goal, "wiki-publication"),
        order: steps.length + 1,
        toolName: this.mcpToolEnabled(
          "wiki",
          ANALYSIS_AGENT_TOOL_WIKI_MCP_PUBLICATION,
        )
          ? ANALYSIS_AGENT_TOOL_WIKI_MCP_PUBLICATION
          : ANALYSIS_AGENT_TOOL_WIKI_PUBLICATION,
        actionKind: "write",
        safetyLevel: "restricted",
        objective:
          "Save the documentation draft under an allowed workspace document root after explicit consent.",
        required: false,
      });
    }

    steps.push({
      stepId: this.stepId(goal, "readiness"),
      order: steps.length + 1,
      toolName: ANALYSIS_AGENT_TOOL_READINESS_VERIFICATION,
      actionKind: "verify",
      safetyLevel: "safe",
      objective:
        "Verify that the required artifacts exist and are grounded in collected source evidence.",
      required: true,
    });

    return {
      runId: goal.runId,
      goal,
      steps,
      createdAt: new Date().toISOString(),
    };
  }

  shouldSkipRemainingSteps(observation: AnalysisAgentObservation): boolean {
    return observation.shouldContinue === false;
  }

  private stepId(goal: AnalysisAgentGoal, suffix: string): string {
    return `${goal.runId}:${suffix}`;
  }

  private mcpToolEnabled(
    server: "tracker" | "wiki" | "tms" | "vlm",
    toolName: AnalysisAgentToolName,
  ): boolean {
    if (!this.config) return true;
    const manifest = this.manifestService?.getManifest() ?? null;
    if (manifest) {
      return (
        this.config.agentMcpTools.enabled &&
        manifest.servers[server].enabled &&
        manifest.tools[toolName]?.enabled !== false &&
        Boolean(manifest.tools[toolName])
      );
    }

    return (
      this.config.agentMcpTools.enabled &&
      this.config.agentMcpTools[server].enabled
    );
  }

  private vlmToolEnabled(): boolean {
    if (!this.config?.vlm.enabled) {
      return false;
    }

    const manifest = this.manifestService?.getManifest() ?? null;
    const manifestTool = manifest?.tools[ANALYSIS_AGENT_TOOL_VLM_VISUAL_READER] ?? null;
    const manifestServer = manifest?.servers.vlm ?? null;

    if (manifestTool?.enabled === false || manifestServer?.enabled === false) {
      return false;
    }

    return true;
  }

  private logVlmPlanning(goal: AnalysisAgentGoal, enabled: boolean): void {
    this.logger?.info("Analysis agent VLM planning decision", {
      module: "core/module-ai/agent",
      operation: "agent_vlm_planning",
      runId: goal.runId,
      rootKey: goal.rootKey,
      enabled,
      vlmEnabled: this.config?.vlm.enabled ?? false,
      agentMcpToolsEnabled: this.config?.agentMcpTools.enabled ?? false,
      vlmAgentToolEnabled: this.config?.agentMcpTools.vlm.enabled ?? false,
      hasManifest: this.manifestService?.getManifest() !== null,
      manifestVlmServerEnabled:
        this.manifestService?.getManifest()?.servers.vlm.enabled ?? null,
      manifestVlmToolEnabled:
        this.manifestService?.getManifest()?.tools[
          ANALYSIS_AGENT_TOOL_VLM_VISUAL_READER
        ]?.enabled ?? null,
    });
  }
}
