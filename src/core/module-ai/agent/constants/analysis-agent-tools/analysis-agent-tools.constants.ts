import type { AnalysisAgentToolDescriptor } from "../../types/analysis-agent/analysis-agent.types";
import { ANALYSIS_AGENT_CORE_TOOL_DESCRIPTORS } from "./catalog/core/core-tool-descriptors.constants";
import { ANALYSIS_AGENT_FUTURE_TOOL_DESCRIPTORS } from "./catalog/future/future-tool-descriptors.constants";
import { ANALYSIS_AGENT_MCP_TOOL_DESCRIPTORS } from "./catalog/mcp/mcp-tool-descriptors.constants";

export * from "./names/tool-names.constants";

export const ANALYSIS_AGENT_TOOL_DESCRIPTORS: readonly AnalysisAgentToolDescriptor[] =
  [
    ...ANALYSIS_AGENT_CORE_TOOL_DESCRIPTORS,
    ...ANALYSIS_AGENT_MCP_TOOL_DESCRIPTORS,
    ...ANALYSIS_AGENT_FUTURE_TOOL_DESCRIPTORS,
  ] as const;
