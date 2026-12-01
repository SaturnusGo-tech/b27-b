import { Injectable, Optional } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { SovaAgentToolManifestService } from "../../../agent-tools/services/sova-agent-tool-manifest/sova-agent-tool-manifest.service";
import { ANALYSIS_AGENT_TOOL_DESCRIPTORS } from "../../constants/analysis-agent-tools/analysis-agent-tools.constants";
import type {
  AnalysisAgentToolDescriptor,
  AnalysisAgentToolName,
} from "../../types/analysis-agent/analysis-agent.types";

@Injectable()
export class AnalysisAgentToolRegistryService {
  public constructor(
    @Optional() private readonly config?: AppConfigService,
    @Optional() private readonly manifestService?: SovaAgentToolManifestService,
  ) {}

  list(): readonly AnalysisAgentToolDescriptor[] {
    return ANALYSIS_AGENT_TOOL_DESCRIPTORS.filter((tool) =>
      this.isEnabled(tool),
    ).map((tool) => this.applyManifest(tool));
  }

  get(name: AnalysisAgentToolName): AnalysisAgentToolDescriptor {
    const tool = this.list().find((candidate) => candidate.name === name);
    if (!tool) {
      throw new DomainValidationError(
        "ANALYSIS_AGENT_TOOL_UNKNOWN",
        "Analysis agent attempted to use an unknown tool",
        { toolName: name },
      );
    }

    return tool;
  }

  private isEnabled(tool: AnalysisAgentToolDescriptor): boolean {
    const manifest = this.manifestService?.getManifest() ?? null;
    const manifestTool = manifest?.tools[tool.name] ?? null;
    if (manifestTool?.enabled === false) return false;

    if (!this.config) return true;
    if (!tool.mcpServer) return true;
    if (tool.provider === "mcp_server" && !this.config.agentMcpTools.enabled) return false;

    if (manifest) {
      if (!manifestTool) return false;
      const manifestServer = manifestTool.server
        ? manifest.servers[manifestTool.server]
        : manifest.servers[tool.mcpServer];
      return manifestServer?.enabled === true;
    }

    return this.config.agentMcpTools[tool.mcpServer]?.enabled === true;
  }

  private applyManifest(
    tool: AnalysisAgentToolDescriptor,
  ): AnalysisAgentToolDescriptor {
    const manifestTool = this.manifestService?.getTool(tool.name);
    if (!manifestTool) return tool;

    return {
      ...tool,
      provider: manifestTool.provider ?? tool.provider,
      mcpServer: manifestTool.server ?? tool.mcpServer,
      externalToolNames:
        manifestTool.externalToolNames.length > 0
          ? manifestTool.externalToolNames
          : tool.externalToolNames,
      description: manifestTool.description ?? tool.description,
    };
  }
}
