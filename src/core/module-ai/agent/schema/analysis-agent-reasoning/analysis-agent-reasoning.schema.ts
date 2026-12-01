import { z } from "zod";

export const ANALYSIS_AGENT_REASONING_SCHEMA_NAME = "analysis_agent_reasoning";

export const ANALYSIS_AGENT_REASONING_TOOL_NAMES = [
  "analysis_scope_context_acquisition",
  "tracker_browser_walkthrough",
  "tracker_result_task_publication",
  "tracker_mcp_issue_reader",
  "tracker_mcp_result_task_publication",
  "analysis_artifact_generation",
  "tms_mcp_test_cases_reader",
  "tms_mcp_test_cases_publication",
  "tms_test_cases_publication",
  "analysis_documentation_draft_generation",
  "wiki_mcp_page_reader",
  "wiki_mcp_documentation_publication",
  "wiki_documentation_publication",
  "figma_mcp_design_reader",
  "miro_mcp_board_reader",
  "devtools_mcp_ui_inspector",
  "vlm_visual_reader",
  "agent_readiness_verification",
] as const;

export const ANALYSIS_AGENT_REASONING_CAPABILITIES = [
  "tracker",
  "wiki",
  "tms",
  "document",
  "browser",
  "vlm",
  "devtools_mcp",
  "figma_mcp",
  "miro_mcp",
  "none",
] as const;

export const analysisAgentReasoningDecisionOutputSchema = z.object({
  phase: z.enum(["observe", "think", "plan", "act", "verify", "replan"]),
  recommendedToolName: z.enum(ANALYSIS_AGENT_REASONING_TOOL_NAMES),
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(360),
  rationaleSummary: z.string().trim().min(1).max(360),
  memorySummary: z.string().trim().min(1).max(360),
  capability: z.enum(ANALYSIS_AGENT_REASONING_CAPABILITIES),
  verificationFocus: z.string().trim().min(1).max(260),
  openQuestion: z.string().trim().max(240).nullable(),
  riskFocus: z.string().trim().max(240).nullable(),
  confidence: z.enum(["low", "medium", "high"]),
});

export type AnalysisAgentReasoningDecisionModelOutput = z.infer<
  typeof analysisAgentReasoningDecisionOutputSchema
>;

export const ANALYSIS_AGENT_REASONING_DECISION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "phase",
    "recommendedToolName",
    "title",
    "summary",
    "rationaleSummary",
    "memorySummary",
    "capability",
    "verificationFocus",
    "openQuestion",
    "riskFocus",
    "confidence",
  ],
  properties: {
    phase: {
      type: "string",
      enum: ["observe", "think", "plan", "act", "verify", "replan"],
    },
    recommendedToolName: {
      type: "string",
      enum: ANALYSIS_AGENT_REASONING_TOOL_NAMES,
    },
    title: { type: "string", maxLength: 120 },
    summary: { type: "string", maxLength: 360 },
    rationaleSummary: { type: "string", maxLength: 360 },
    memorySummary: { type: "string", maxLength: 360 },
    capability: {
      type: "string",
      enum: ANALYSIS_AGENT_REASONING_CAPABILITIES,
    },
    verificationFocus: { type: "string", maxLength: 260 },
    openQuestion: { type: ["string", "null"], maxLength: 240 },
    riskFocus: { type: ["string", "null"], maxLength: 240 },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
  },
} as const;
