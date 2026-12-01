import type { AnalysisAgentToolDescriptor } from "../../../../types/analysis-agent/analysis-agent.types";
import {
  ANALYSIS_AGENT_TOOL_ARTIFACT_GENERATION,
  ANALYSIS_AGENT_TOOL_CONTEXT_ACQUISITION,
  ANALYSIS_AGENT_TOOL_DOCUMENTATION_DRAFT,
  ANALYSIS_AGENT_TOOL_READINESS_VERIFICATION,
  ANALYSIS_AGENT_TOOL_TMS_TEST_CASES_PUBLICATION,
  ANALYSIS_AGENT_TOOL_TRACKER_BROWSER_WALKTHROUGH,
  ANALYSIS_AGENT_TOOL_TRACKER_PUBLICATION,
  ANALYSIS_AGENT_TOOL_WIKI_PUBLICATION,
} from "../../names/tool-names.constants";

export const ANALYSIS_AGENT_CORE_TOOL_DESCRIPTORS: readonly AnalysisAgentToolDescriptor[] =
  [
    {
      name: ANALYSIS_AGENT_TOOL_CONTEXT_ACQUISITION,
      actionKind: "read",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "sova_internal",
      capability: "tracker",
      agentTool: true,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Collects Tracker task graph, bound documentation, comments and source evidence through the existing acquisition pipeline.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_TRACKER_BROWSER_WALKTHROUGH,
      actionKind: "read",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "browser",
      capability: "browser",
      agentTool: true,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Opens the root Tracker task in a real logged-in browser and visually walks through it. Visual-only: analysis data still comes from HTTP acquisition.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_TRACKER_PUBLICATION,
      actionKind: "write",
      safetyLevel: "restricted",
      mutatesExternalState: true,
      provider: "sova_internal",
      capability: "tracker",
      agentTool: false,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Legacy internal Tracker publication boundary. New agent plans should prefer tracker_mcp_result_task_publication.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_ARTIFACT_GENERATION,
      actionKind: "generate",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "model",
      capability: "none",
      agentTool: true,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Runs the template-aware AI artifact generation pipeline for review and/or test cases.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_TMS_TEST_CASES_PUBLICATION,
      actionKind: "write",
      safetyLevel: "restricted",
      mutatesExternalState: true,
      provider: "sova_internal",
      capability: "tms",
      agentTool: false,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Legacy TMS publication alias. New agent plans should prefer tms_mcp_test_cases_publication.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_DOCUMENTATION_DRAFT,
      actionKind: "generate",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "sova_internal",
      capability: "wiki",
      agentTool: true,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Builds a deterministic Wiki-ready documentation draft from evidence and generated artifacts.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_WIKI_PUBLICATION,
      actionKind: "write",
      safetyLevel: "restricted",
      mutatesExternalState: true,
      provider: "sova_internal",
      capability: "wiki",
      agentTool: false,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Legacy Wiki publication boundary. New agent plans should prefer wiki_mcp_documentation_publication.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_READINESS_VERIFICATION,
      actionKind: "verify",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "sova_internal",
      capability: "none",
      agentTool: true,
      mcpServer: null,
      externalToolNames: [],
      description:
        "Checks whether the agent produced artifacts required by the mode and source context.",
    },
  ] as const;
