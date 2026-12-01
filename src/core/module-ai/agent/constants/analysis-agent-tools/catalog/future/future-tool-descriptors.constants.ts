import type { AnalysisAgentToolDescriptor } from "../../../../types/analysis-agent/analysis-agent.types";
import {
  ANALYSIS_AGENT_TOOL_DEVTOOLS_MCP_UI_INSPECTOR,
  ANALYSIS_AGENT_TOOL_FIGMA_MCP_DESIGN_READER,
  ANALYSIS_AGENT_TOOL_MIRO_MCP_BOARD_READER,
  ANALYSIS_AGENT_TOOL_VLM_VISUAL_READER,
} from "../../names/tool-names.constants";

export const ANALYSIS_AGENT_FUTURE_TOOL_DESCRIPTORS: readonly AnalysisAgentToolDescriptor[] =
  [
    {
      name: ANALYSIS_AGENT_TOOL_FIGMA_MCP_DESIGN_READER,
      actionKind: "read",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "mcp_server",
      capability: "figma_mcp",
      agentTool: true,
      mcpServer: "figma",
      externalToolNames: ["read_file", "read_frame", "read_comments"],
      description:
        "Future Figma MCP reader for design files, frames, components and design comments.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_MIRO_MCP_BOARD_READER,
      actionKind: "read",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "mcp_server",
      capability: "miro_mcp",
      agentTool: true,
      mcpServer: "miro",
      externalToolNames: ["read_board", "read_items", "read_comments"],
      description:
        "Future Miro MCP reader for boards, diagrams and workflow evidence.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_DEVTOOLS_MCP_UI_INSPECTOR,
      actionKind: "read",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "mcp_server",
      capability: "devtools_mcp",
      agentTool: true,
      mcpServer: "devtools",
      externalToolNames: [
        "dom_snapshot",
        "network_log",
        "console_errors",
        "accessibility_tree",
      ],
      description:
        "Future DevTools MCP reader for DOM, network, console and accessibility evidence.",
    },
    {
      name: ANALYSIS_AGENT_TOOL_VLM_VISUAL_READER,
      actionKind: "read",
      safetyLevel: "safe",
      mutatesExternalState: false,
      provider: "model",
      capability: "vlm",
      agentTool: true,
      mcpServer: "vlm",
      externalToolNames: ["read_image", "read_pdf_page", "visual_diff"],
      description:
        "VLM boundary for screenshots, image attachments, diagrams and visual evidence.",
    },
  ] as const;
