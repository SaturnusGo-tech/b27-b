import { Injectable } from "@nestjs/common";

import type {
  AnalysisAgentCapabilityKind,
  AnalysisAgentDecision,
  AnalysisAgentToolName,
} from "../../../../types/analysis-agent/analysis-agent.types";
import type { AnalysisAgentReasoningDecisionModelOutput } from "../../../../schema/analysis-agent-reasoning/analysis-agent-reasoning.schema";
import type {
  AnalysisAgentDecisionInput,
  AnalysisAgentVisibleBrowserDecisionInput,
} from "../../runtime-types/analysis-agent-reasoning-runtime.types";

@Injectable()
export class AnalysisAgentDecisionFactory {
  public fromModel(
    input: AnalysisAgentDecisionInput,
    output: AnalysisAgentReasoningDecisionModelOutput,
    ordinal: number,
  ): AnalysisAgentDecision {
    return this.modelDecision(input, output, ordinal, input.step.toolName);
  }

  public visibleFromModel(
    input: AnalysisAgentVisibleBrowserDecisionInput,
    output: AnalysisAgentReasoningDecisionModelOutput,
    ordinal: number,
  ): AnalysisAgentDecision {
    return this.modelDecision(input, output, ordinal, input.step.toolName);
  }

  public fallback(
    input: AnalysisAgentDecisionInput,
    modelBacked: boolean,
    ordinal: number,
  ): AnalysisAgentDecision {
    const capability = this.capabilityForTool(input.step.toolName);
    const title =
      input.goal.language === "en"
        ? `Execute ${input.step.toolName}`
        : `Выполняю ${input.step.toolName}`;

    return {
      decisionId: this.decisionId(input.goal.runId, input.step.stepId, ordinal),
      phase: input.descriptor.actionKind === "verify" ? "verify" : "act",
      stepId: input.step.stepId,
      toolName: input.step.toolName,
      recommendedToolName: input.step.toolName,
      title,
      summary: this.fallbackSummary(input),
      rationaleSummary:
        input.goal.language === "en"
          ? "The step is allowed by policy and belongs to the current execution plan."
          : "Шаг разрешён policy gate и входит в текущий план выполнения.",
      memorySummary:
        input.observations.at(-1)?.summary ??
        (input.goal.language === "en"
          ? "No previous observations yet."
          : "Предыдущих observation ещё нет."),
      capability,
      verificationFocus:
        input.goal.language === "en"
          ? "Verify that the step produced bounded, evidence-linked output."
          : "Проверить, что шаг дал bounded-результат с привязкой к evidence.",
      openQuestion: null,
      riskFocus: null,
      confidence: "medium",
      modelBacked,
      createdAt: new Date().toISOString(),
    };
  }

  public visibleFallback(
    input: AnalysisAgentVisibleBrowserDecisionInput,
    modelBacked: boolean,
    ordinal: number,
  ): AnalysisAgentDecision {
    const isEnglish = input.goal.language === "en";

    return {
      decisionId: this.decisionId(
        input.goal.runId,
        `${input.step.stepId}:${input.subjectKey}`,
        ordinal,
      ),
      phase: "think",
      stepId: input.step.stepId,
      toolName: input.step.toolName,
      recommendedToolName: input.step.toolName,
      title: isEnglish
        ? `Checking ${input.subjectKey}`
        : `Проверяю ${input.subjectKey}`,
      summary: isEnglish
        ? `SOVA compares this source with the root scope: ${input.objective}.`
        : `SOVA сверяет этот источник с root scope: ${input.objective}.`,
      rationaleSummary: input.evidenceSummary,
      memorySummary: isEnglish
        ? "Visible walkthrough decision uses bounded source context."
        : "Видимое решение walkthrough опирается на bounded source context.",
      capability: input.capability,
      verificationFocus: isEnglish
        ? "Check source consistency, comments and possible gaps."
        : "Проверить согласованность источника, комментарии и возможные пробелы.",
      openQuestion:
        input.subjectKind === "transition"
          ? null
          : isEnglish
            ? "Does this source change or narrow the root requirement?"
            : "Меняет ли этот источник исходное требование или сужает его?",
      riskFocus:
        input.subjectKind === "document"
          ? isEnglish
            ? "Document may contain a rule missing from Tracker."
            : "Документ может содержать правило, которого нет в Tracker."
          : null,
      confidence: "medium",
      modelBacked,
      createdAt: new Date().toISOString(),
    };
  }

  private modelDecision(
    input: Pick<AnalysisAgentDecisionInput, "goal" | "step">,
    output: AnalysisAgentReasoningDecisionModelOutput,
    ordinal: number,
    toolName: AnalysisAgentToolName,
  ): AnalysisAgentDecision {
    return {
      decisionId: this.decisionId(input.goal.runId, input.step.stepId, ordinal),
      phase: output.phase,
      stepId: input.step.stepId,
      toolName,
      recommendedToolName: output.recommendedToolName,
      title: output.title,
      summary: output.summary,
      rationaleSummary: output.rationaleSummary,
      memorySummary: output.memorySummary,
      capability: output.capability,
      verificationFocus: output.verificationFocus,
      openQuestion: this.nullIfBlank(output.openQuestion),
      riskFocus: this.nullIfBlank(output.riskFocus),
      confidence: output.confidence,
      modelBacked: true,
      createdAt: new Date().toISOString(),
    };
  }

  private fallbackSummary(input: AnalysisAgentDecisionInput): string {
    return input.goal.language === "en"
      ? `SOVA keeps the bounded plan and executes the next safe step: ${input.step.objective}.`
      : `SOVA сохраняет bounded-план и выполняет следующий безопасный шаг: ${input.step.objective}.`;
  }

  private capabilityForTool(toolName: AnalysisAgentToolName): AnalysisAgentCapabilityKind {
    if (toolName === "analysis_scope_context_acquisition") return "tracker";
    if (toolName === "tracker_browser_walkthrough") return "browser";
    if (toolName.includes("tracker")) return "tracker";
    if (toolName.includes("tms")) return "tms";
    if (toolName.includes("wiki")) return "wiki";
    if (toolName === "figma_mcp_design_reader") return "figma_mcp";
    if (toolName === "miro_mcp_board_reader") return "miro_mcp";
    if (toolName === "devtools_mcp_ui_inspector") return "devtools_mcp";
    if (toolName === "vlm_visual_reader") return "vlm";
    return "none";
  }

  private decisionId(runId: string, stepId: string, ordinal: number): string {
    return `${runId}:decision:${ordinal}:${stepId}`;
  }

  private nullIfBlank(value: string | null): string | null {
    if (value === null) return null;
    return value.trim() || null;
  }
}
