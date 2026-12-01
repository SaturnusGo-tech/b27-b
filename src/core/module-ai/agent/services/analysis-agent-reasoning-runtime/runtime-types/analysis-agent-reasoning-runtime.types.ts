import type {
  AnalysisAgentCapabilityKind,
  AnalysisAgentDecision,
  AnalysisAgentGoal,
  AnalysisAgentObservation,
  AnalysisAgentPlanStep,
  AnalysisAgentRuntimeState,
  AnalysisAgentToolDescriptor,
} from "../../../types/analysis-agent/analysis-agent.types";

export type AnalysisAgentRuntimeMemoryState = {
  runId: string;
  decisions: AnalysisAgentDecision[];
  observations: AnalysisAgentObservation[];
  lastSummary: string | null;
  lastOpenQuestion: string | null;
  lastRiskFocus: string | null;
  capabilitiesUsed: Set<AnalysisAgentCapabilityKind>;
};

export type AnalysisAgentDecisionInput = Readonly<{
  goal: AnalysisAgentGoal;
  step: AnalysisAgentPlanStep;
  descriptor: AnalysisAgentToolDescriptor;
  observations: readonly AnalysisAgentObservation[];
  runtimeState: AnalysisAgentRuntimeState;
  availableTools: readonly AnalysisAgentToolDescriptor[];
}>;

export type AnalysisAgentVisibleBrowserDecisionInput = Readonly<{
  goal: AnalysisAgentGoal;
  step: AnalysisAgentPlanStep;
  subjectKind: "tracker_task" | "document" | "transition";
  subjectKey: string;
  subjectTitle: string;
  objective: string;
  evidenceSummary: string;
  capability: AnalysisAgentCapabilityKind;
}>;

export type AnalysisAgentModelDecisionOutcome =
  | Readonly<{ kind: "value"; value: unknown }>
  | Readonly<{ kind: "error"; error: unknown }>;
