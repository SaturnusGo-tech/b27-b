import { Injectable } from "@nestjs/common";

import type {
  AnalysisAgentObservation,
  AnalysisAgentReasoningMemory,
} from "../../../types/analysis-agent/analysis-agent.types";
import type {
  AnalysisAgentDecisionInput,
  AnalysisAgentVisibleBrowserDecisionInput,
} from "../runtime-types/analysis-agent-reasoning-runtime.types";

@Injectable()
export class AnalysisAgentReasoningPromptBuilder {
  public buildDecisionPrompt(
    input: AnalysisAgentDecisionInput,
    memory: AnalysisAgentReasoningMemory,
  ): string {
    const state = input.runtimeState;
    const languageHint = this.languageHint(input.goal.language);

    return [
      "You are SOVA Agent Runtime v2, a bounded enterprise analysis agent.",
      "You supervise one safe tool step at a time. Do not reveal hidden chain-of-thought.",
      "Return only concise, evidence-oriented decision trace fields allowed by the JSON schema.",
      languageHint,
      "",
      "Goal:",
      `- root issue: ${input.goal.rootKey}`,
      `- mode: ${input.goal.mode}`,
      `- template: ${input.goal.template.code}`,
      `- requested step: ${input.step.order}. ${input.step.toolName}`,
      `- step objective: ${input.step.objective}`,
      `- step safety: ${input.descriptor.actionKind}/${input.descriptor.safetyLevel}, mutates=${input.descriptor.mutatesExternalState}`,
      "",
      "Available tools:",
      ...input.availableTools.map((tool) => this.toolLine(tool)),
      "",
      "Runtime memory:",
      ...this.memoryLines(memory),
      "",
      "Current state:",
      `- context: ${state.context ? `${state.context.trackerTasks.length} tracker tasks, ${state.context.evidenceSegments.length} evidence segments, ${state.context.documentationBindings.length} docs` : "not collected"}`,
      `- requirements review: ${state.requirementsReview ? "present" : "absent"}`,
      `- test cases: ${state.testCases ? "present" : "absent"}`,
      `- documentation draft: ${state.documentation ? state.documentation.draft.decision.status : "absent"}`,
      "",
      "Recent observations:",
      ...this.recentObservations(input.observations),
      "",
      "Decision rule:",
      "- recommendedToolName may equal the requested step unless there is a strong reason to replan.",
      "- capability must describe the main surface/tool family the human should see in visual trace.",
      "- summary/rationale/memorySummary must be short and safe to show in UI.",
    ].join("\n");
  }

  public buildVisibleBrowserPrompt(
    input: AnalysisAgentVisibleBrowserDecisionInput,
    memory: AnalysisAgentReasoningMemory,
  ): string {
    return [
      "You are SOVA Agent Runtime v2 controlling the visible browser walkthrough.",
      "Write a concise visible intention for the human watching the browser stream.",
      "Do not reveal hidden chain-of-thought. Return only the JSON schema fields.",
      this.languageHint(input.goal.language),
      "",
      "Goal:",
      `- root issue: ${input.goal.rootKey}`,
      `- mode: ${input.goal.mode}`,
      `- current browser subject kind: ${input.subjectKind}`,
      `- current browser subject key: ${input.subjectKey}`,
      `- current browser subject title: ${input.subjectTitle}`,
      `- objective: ${input.objective}`,
      `- evidence summary: ${input.evidenceSummary}`,
      "",
      "Runtime memory:",
      ...this.memoryLines(memory),
      "",
      "Visible decision style:",
      "- title: what SOVA is checking now, not a generic action.",
      "- summary: mention the concrete doubt/risk/source relation being validated.",
      "- openQuestion: a real question SOVA wants to close, or null.",
      "- riskFocus: a concrete risk area, or null.",
      "- recommendedToolName must be tracker_browser_walkthrough.",
      "- capability should match the current subject.",
    ].join("\n");
  }

  private languageHint(language: "ru" | "en"): string {
    return language === "en"
      ? "Return all user-facing text in English."
      : "Return all user-facing text in Russian.";
  }

  private toolLine(
    tool: AnalysisAgentDecisionInput["availableTools"][number],
  ): string {
    return [
      `- ${tool.name}: ${tool.actionKind}/${tool.safetyLevel}`,
      `provider=${tool.provider}`,
      `capability=${tool.capability}`,
      `agentTool=${tool.agentTool}`,
      `mcpServer=${tool.mcpServer ?? "none"}`,
      `externalTools=${tool.externalToolNames.join(",") || "none"}`,
      `mutates=${tool.mutatesExternalState}`,
      tool.description,
    ].join("; ");
  }

  private memoryLines(memory: AnalysisAgentReasoningMemory): readonly string[] {
    return [
      `- decisions: ${memory.decisionsCount}`,
      `- observations: ${memory.observationsCount}`,
      `- last summary: ${memory.lastSummary ?? "none"}`,
      `- last open question: ${memory.lastOpenQuestion ?? "none"}`,
      `- last risk focus: ${memory.lastRiskFocus ?? "none"}`,
      `- capabilities used: ${memory.capabilitiesUsed.join(", ") || "none"}`,
    ];
  }

  private recentObservations(
    observations: readonly AnalysisAgentObservation[],
  ): readonly string[] {
    const recent = observations.slice(-5);
    if (recent.length === 0) return ["- none"];

    return recent.map(
      (observation) =>
        `- ${observation.toolName}: ${observation.status}; ${observation.summary}; metrics=${this.safeMetrics(observation.metrics)}`,
    );
  }

  private safeMetrics(metrics: AnalysisAgentObservation["metrics"]): string {
    return Object.entries(metrics)
      .slice(0, 12)
      .map(([key, value]) => `${key}:${value}`)
      .join(", ");
  }
}
