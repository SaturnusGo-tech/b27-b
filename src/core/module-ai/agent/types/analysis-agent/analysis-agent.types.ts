import type { AiModelSelection } from "../../../analysis/types/ai-model-selection/ai-model-selection.types";
import type { RequirementsReviewArtifact } from "../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { AnalysisDocumentationArtifact, AnalysisWikiDocumentationRequest } from "../../../documentation/types/analysis-documentation/analysis-documentation.types";
import type { ResolvedAnalysisTemplate } from "../../../templates/types/analysis-template/analysis-template.types";
import type { AnalysisMode } from "../../../sessions/types/analysis-mode/analysis-mode";

export type AnalysisAgentActionKind = "read" | "write" | "generate" | "verify";
export type AnalysisAgentSafetyLevel =
  | "safe"
  | "restricted"
  | "requires_confirmation";
export type AnalysisAgentToolProvider =
  | "sova_internal"
  | "mcp_server"
  | "browser"
  | "model";

export type AnalysisAgentToolName =
  | "analysis_scope_context_acquisition"
  | "tracker_browser_walkthrough"
  | "tracker_result_task_publication"
  | "tracker_mcp_issue_reader"
  | "tracker_mcp_result_task_publication"
  | "analysis_artifact_generation"
  | "tms_mcp_test_cases_reader"
  | "tms_mcp_test_cases_publication"
  | "tms_test_cases_publication"
  | "analysis_documentation_draft_generation"
  | "wiki_mcp_page_reader"
  | "wiki_mcp_documentation_publication"
  | "wiki_documentation_publication"
  | "figma_mcp_design_reader"
  | "miro_mcp_board_reader"
  | "devtools_mcp_ui_inspector"
  | "vlm_visual_reader"
  | "agent_readiness_verification";

export type AnalysisAgentStepStatus =
  | "planned"
  | "running"
  | "completed"
  | "skipped"
  | "failed";

export type AnalysisAgentStopReason =
  | "goal_completed"
  | "max_steps_reached"
  | "blocked_by_policy"
  | "insufficient_context"
  | "tool_failed";

export type AnalysisAgentGoal = Readonly<{
  runId: string;
  sessionId: string;
  scopeId: string;
  scopeIndex: number;
  rootKey: string;
  rootReference: string;
  mode: AnalysisMode;
  language: "ru" | "en";
  template: ResolvedAnalysisTemplate;
  modelSelection: AiModelSelection;
  populateTrackerTask: boolean;
  publishTestCasesToTms: boolean;
  wikiDocumentation: AnalysisWikiDocumentationRequest;
  browserActionsEnabled: boolean;
}>;

export type AnalysisAgentToolDescriptor = Readonly<{
  name: AnalysisAgentToolName;
  actionKind: AnalysisAgentActionKind;
  safetyLevel: AnalysisAgentSafetyLevel;
  mutatesExternalState: boolean;
  provider: AnalysisAgentToolProvider;
  capability: AnalysisAgentCapabilityKind;
  agentTool: boolean;
  mcpServer: "tracker" | "wiki" | "tms" | "figma" | "miro" | "devtools" | "vlm" | null;
  externalToolNames: readonly string[];
  description: string;
}>;

export type AnalysisAgentPlanStep = Readonly<{
  stepId: string;
  order: number;
  toolName: AnalysisAgentToolName;
  actionKind: AnalysisAgentActionKind;
  safetyLevel: AnalysisAgentSafetyLevel;
  objective: string;
  required: boolean;
}>;

export type AnalysisAgentPlan = Readonly<{
  runId: string;
  goal: AnalysisAgentGoal;
  steps: readonly AnalysisAgentPlanStep[];
  createdAt: string;
}>;

export type AnalysisAgentStepRecord = Readonly<{
  step: AnalysisAgentPlanStep;
  status: AnalysisAgentStepStatus;
  startedAt: string | null;
  completedAt: string | null;
  observation: AnalysisAgentObservation | null;
}>;

export type AnalysisAgentObservation = Readonly<{
  stepId: string;
  toolName: AnalysisAgentToolName;
  status: Exclude<AnalysisAgentStepStatus, "planned" | "running">;
  summary: string;
  metrics: Readonly<Record<string, string | number | boolean | null>>;
  shouldContinue: boolean;
  stopReason?: AnalysisAgentStopReason;
}>;

export type AnalysisAgentRuntimeState = Readonly<{
  context: SourceContext | null;
  requirementsReview: RequirementsReviewArtifact | null;
  testCases: TestCasesArtifact | null;
  documentation: AnalysisDocumentationArtifact | null;
}>;

export type AnalysisAgentRunSummary = Readonly<{
  runId: string;
  status: "completed" | "failed" | "blocked";
  stopReason: AnalysisAgentStopReason;
  stepsPlanned: number;
  stepsExecuted: number;
  stepsCompleted: number;
  stepsFailed: number;
  startedAt: string;
  completedAt: string;
}>;

export type AnalysisAgentDecisionPhase =
  | "observe"
  | "think"
  | "plan"
  | "act"
  | "verify"
  | "replan";

export type AnalysisAgentCapabilityKind =
  | "tracker"
  | "wiki"
  | "tms"
  | "document"
  | "browser"
  | "vlm"
  | "devtools_mcp"
  | "figma_mcp"
  | "miro_mcp"
  | "none";

export type AnalysisAgentDecision = Readonly<{
  decisionId: string;
  phase: AnalysisAgentDecisionPhase;
  stepId: string;
  toolName: AnalysisAgentToolName;
  recommendedToolName: AnalysisAgentToolName;
  title: string;
  summary: string;
  rationaleSummary: string;
  memorySummary: string;
  capability: AnalysisAgentCapabilityKind;
  verificationFocus: string;
  openQuestion: string | null;
  riskFocus: string | null;
  confidence: "low" | "medium" | "high";
  modelBacked: boolean;
  createdAt: string;
}>;

export type AnalysisAgentReasoningMemory = Readonly<{
  runId: string;
  decisionsCount: number;
  observationsCount: number;
  lastSummary: string | null;
  lastOpenQuestion: string | null;
  lastRiskFocus: string | null;
  capabilitiesUsed: readonly AnalysisAgentCapabilityKind[];
}>;
