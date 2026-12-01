import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { AiChatCompletionsClient } from "../../../analysis/services/ai-chat-completions/ai-chat-completions.client";
import {
  ANALYSIS_AGENT_REASONING_DECISION_JSON_SCHEMA,
  ANALYSIS_AGENT_REASONING_SCHEMA_NAME,
  analysisAgentReasoningDecisionOutputSchema,
} from "../../schema/analysis-agent-reasoning/analysis-agent-reasoning.schema";
import type {
  AnalysisAgentDecision,
  AnalysisAgentObservation,
  AnalysisAgentReasoningMemory,
} from "../../types/analysis-agent/analysis-agent.types";
import { AnalysisAgentDecisionFactory } from "./decisions/factory/analysis-agent-decision.factory";
import { AnalysisAgentDecisionTimeoutRunner } from "./decisions/timeout/analysis-agent-decision-timeout.runner";
import { AnalysisAgentReasoningMemoryStore } from "./memory/analysis-agent-reasoning-memory.store";
import { AnalysisAgentReasoningPromptBuilder } from "./prompts/analysis-agent-reasoning-prompt.builder";
import type {
  AnalysisAgentDecisionInput,
  AnalysisAgentVisibleBrowserDecisionInput,
} from "./runtime-types/analysis-agent-reasoning-runtime.types";

@Injectable()
export class AnalysisAgentReasoningRuntimeService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly ai: AiChatCompletionsClient,
    private readonly logger: StructuredLoggerService,
    private readonly memory: AnalysisAgentReasoningMemoryStore,
    private readonly prompts: AnalysisAgentReasoningPromptBuilder,
    private readonly decisions: AnalysisAgentDecisionFactory,
    private readonly timeouts: AnalysisAgentDecisionTimeoutRunner,
  ) {}

  public async decide(
    input: AnalysisAgentDecisionInput,
  ): Promise<AnalysisAgentDecision> {
    const memory = this.memory.get(input.goal.runId);
    const ordinal = memory.decisions.length + 1;
    const fallback = (): AnalysisAgentDecision =>
      this.decisions.fallback(input, false, ordinal);

    if (!this.canCallModel(memory.decisions.length)) {
      const decision = fallback();
      this.memory.recordDecision(memory, decision);
      return decision;
    }

    try {
      const raw = await this.timeouts.run({
        run: (signal) =>
          this.ai.createStructuredObject({
            schemaName: ANALYSIS_AGENT_REASONING_SCHEMA_NAME,
            schema: ANALYSIS_AGENT_REASONING_DECISION_JSON_SCHEMA,
            prompt: this.prompts.buildDecisionPrompt(
              input,
              this.memory.toPublicMemory(memory),
            ),
            modelSelection: input.goal.modelSelection,
          }, signal),
        timeoutMs: this.config.analysisAgent.reasoningDecisionTimeoutMs,
        fallback,
        log: this.logContext(input, "agent_reasoning_decision"),
      });
      const parsed = analysisAgentReasoningDecisionOutputSchema.parse(raw);
      const decision = this.decisions.fromModel(input, parsed, ordinal);
      this.memory.recordDecision(memory, decision);
      return decision;
    } catch (error) {
      const decision = fallback();
      this.memory.recordDecision(memory, decision);
      this.warnFallback(input, "agent_reasoning_decision", error);
      return decision;
    }
  }

  public async decideVisibleBrowserAction(
    input: AnalysisAgentVisibleBrowserDecisionInput,
  ): Promise<AnalysisAgentDecision> {
    const memory = this.memory.get(input.goal.runId);
    const ordinal = memory.decisions.length + 1;
    const fallback = (): AnalysisAgentDecision =>
      this.decisions.visibleFallback(input, false, ordinal);

    if (!this.canCallModel(memory.decisions.length)) {
      const decision = fallback();
      this.memory.recordDecision(memory, decision);
      return decision;
    }

    try {
      const raw = await this.timeouts.run({
        run: (signal) =>
          this.ai.createStructuredObject({
            schemaName: ANALYSIS_AGENT_REASONING_SCHEMA_NAME,
            schema: ANALYSIS_AGENT_REASONING_DECISION_JSON_SCHEMA,
            prompt: this.prompts.buildVisibleBrowserPrompt(
              input,
              this.memory.toPublicMemory(memory),
            ),
            modelSelection: input.goal.modelSelection,
          }, signal),
        timeoutMs: this.config.analysisAgent.visibleReasoningDecisionTimeoutMs,
        fallback,
        log: {
          ...this.logContext(input, "agent_visible_browser_decision"),
          subjectKind: input.subjectKind,
          subjectKey: input.subjectKey,
        },
      });
      const parsed = analysisAgentReasoningDecisionOutputSchema.parse(raw);
      const decision = this.decisions.visibleFromModel(input, parsed, ordinal);
      this.memory.recordDecision(memory, decision);
      return decision;
    } catch (error) {
      const decision = fallback();
      this.memory.recordDecision(memory, decision);
      this.warnFallback(input, "agent_visible_browser_decision", error);
      return decision;
    }
  }

  public observe(
    runId: string,
    observation: AnalysisAgentObservation,
    decision: AnalysisAgentDecision | null,
  ): AnalysisAgentReasoningMemory {
    return this.memory.observe(runId, observation, decision);
  }

  public finish(runId: string): void {
    this.memory.finish(runId);
  }

  private canCallModel(decisionsCount: number): boolean {
    return (
      this.config.analysisAgent.reasoningRuntimeEnabled &&
      decisionsCount < this.config.analysisAgent.reasoningMaxDecisionsPerScope
    );
  }

  private logContext(
    input: AnalysisAgentDecisionInput | AnalysisAgentVisibleBrowserDecisionInput,
    operation: string,
  ): Readonly<Record<string, string | number | boolean | null>> {
    return {
      operation,
      sessionId: input.goal.sessionId,
      scopeId: input.goal.scopeId,
      rootKey: input.goal.rootKey,
      stepId: input.step.stepId,
      toolName: input.step.toolName,
    };
  }

  private warnFallback(
    input: AnalysisAgentDecisionInput | AnalysisAgentVisibleBrowserDecisionInput,
    operation: string,
    error: unknown,
  ): void {
    this.logger.warn("Analysis agent reasoning decision fell back", {
      module: "core/module-ai/agent",
      ...this.logContext(input, operation),
      code: "AGENT_REASONING_FALLBACK",
      errorMessage: this.safeErrorMessage(error),
    });
  }

  private safeErrorMessage(error: unknown): string {
    if (!(error instanceof Error) || !error.message.trim()) {
      return "Agent reasoning decision failed";
    }
    return error.message.replace(/\s+/g, " ").slice(0, 300);
  }
}
