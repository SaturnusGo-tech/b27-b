import { Injectable } from "@nestjs/common";

import type {
  AnalysisAgentDecision,
  AnalysisAgentObservation,
  AnalysisAgentReasoningMemory,
} from "../../../types/analysis-agent/analysis-agent.types";
import type { AnalysisAgentRuntimeMemoryState } from "../runtime-types/analysis-agent-reasoning-runtime.types";

@Injectable()
export class AnalysisAgentReasoningMemoryStore {
  private readonly memories = new Map<string, AnalysisAgentRuntimeMemoryState>();

  public get(runId: string): AnalysisAgentRuntimeMemoryState {
    const existing = this.memories.get(runId);
    if (existing) return existing;

    const memory: AnalysisAgentRuntimeMemoryState = {
      runId,
      decisions: [],
      observations: [],
      lastSummary: null,
      lastOpenQuestion: null,
      lastRiskFocus: null,
      capabilitiesUsed: new Set(),
    };
    this.memories.set(runId, memory);
    return memory;
  }

  public recordDecision(
    memory: AnalysisAgentRuntimeMemoryState,
    decision: AnalysisAgentDecision,
  ): void {
    memory.decisions.push(decision);
    memory.lastSummary = decision.memorySummary;
    if (decision.openQuestion) memory.lastOpenQuestion = decision.openQuestion;
    if (decision.riskFocus) memory.lastRiskFocus = decision.riskFocus;
    memory.capabilitiesUsed.add(decision.capability);
  }

  public observe(
    runId: string,
    observation: AnalysisAgentObservation,
    decision: AnalysisAgentDecision | null,
  ): AnalysisAgentReasoningMemory {
    const memory = this.get(runId);
    memory.observations.push(observation);
    memory.lastSummary = observation.summary;
    if (decision?.openQuestion) memory.lastOpenQuestion = decision.openQuestion;
    if (decision?.riskFocus) memory.lastRiskFocus = decision.riskFocus;
    if (decision) memory.capabilitiesUsed.add(decision.capability);
    return this.toPublicMemory(memory);
  }

  public toPublicMemory(
    memory: AnalysisAgentRuntimeMemoryState,
  ): AnalysisAgentReasoningMemory {
    return {
      runId: memory.runId,
      decisionsCount: memory.decisions.length,
      observationsCount: memory.observations.length,
      lastSummary: memory.lastSummary,
      lastOpenQuestion: memory.lastOpenQuestion,
      lastRiskFocus: memory.lastRiskFocus,
      capabilitiesUsed: [...memory.capabilitiesUsed],
    };
  }

  public finish(runId: string): void {
    this.memories.delete(runId);
  }
}
