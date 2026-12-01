import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Injectable } from "@nestjs/common";
import { parse as parseYaml } from "yaml";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { ConfigurationError } from "../../../../../shared/errors/exceptions/configuration/configuration.error";
import type {
  AnalysisAgentToolName,
  AnalysisAgentToolProvider,
} from "../../../agent/types/analysis-agent/analysis-agent.types";
import {
  SOVA_AGENT_TOOL_SERVER_KEYS,
  sovaAgentToolManifestSchema,
  type SovaAgentToolRawManifest,
} from "../../schema/sova-agent-tool-manifest/sova-agent-tool-manifest.schema";
import type {
  SovaAgentToolManifest,
  SovaAgentToolManifestServer,
  SovaAgentToolManifestTool,
  SovaAgentToolServerKey,
  SovaAgentToolTransport,
} from "../../types/sova-agent-tool-manifest/sova-agent-tool-manifest.types";

@Injectable()
export class SovaAgentToolManifestService {
  private readonly manifest: SovaAgentToolManifest | null;

  public constructor(private readonly config: AppConfigService) {
    this.manifest = this.loadManifest();
  }

  public getManifest(): SovaAgentToolManifest | null {
    return this.manifest;
  }

  public getTool(name: AnalysisAgentToolName): SovaAgentToolManifestTool | null {
    return this.manifest?.tools[name] ?? null;
  }

  public getServer(
    key: SovaAgentToolServerKey,
  ): SovaAgentToolManifestServer | null {
    return this.manifest?.servers[key] ?? null;
  }

  private loadManifest(): SovaAgentToolManifest | null {
    const configuredPath = this.config.agentMcpTools.manifestPath;
    if (!configuredPath) {
      return null;
    }

    const manifestPath = resolve(configuredPath);
    if (!existsSync(manifestPath)) {
      if (this.config.agentMcpTools.manifestRequired) {
        throw new ConfigurationError(
          `AI agent tool manifest was not found: ${manifestPath}`,
        );
      }
      return null;
    }

    try {
      const parsed = sovaAgentToolManifestSchema.parse(
        parseYaml(readFileSync(manifestPath, "utf8")),
      );
      return this.normalize(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown parse error";
      throw new ConfigurationError(
        `AI agent tool manifest is invalid: ${manifestPath}: ${message}`,
      );
    }
  }

  private normalize(raw: SovaAgentToolRawManifest): SovaAgentToolManifest {
    const rawServers = raw.servers ?? {};
    const servers = Object.fromEntries(
      SOVA_AGENT_TOOL_SERVER_KEYS.map((key) => {
        const fallback = this.defaultServer(key);
        const override = rawServers[key];
        return [
          key,
          {
            enabled: override?.enabled ?? fallback.enabled,
            label: override?.label ?? fallback.label,
            transport: override?.transport ?? fallback.transport,
            url: override?.url ?? fallback.url,
            command: override?.command ?? fallback.command,
            args: override?.args ?? fallback.args,
            readonlyMode: override?.readonlyMode ?? fallback.readonlyMode,
            mutableOperationsEnabled:
              override?.mutableOperationsEnabled ??
              fallback.mutableOperationsEnabled,
          } satisfies SovaAgentToolManifestServer,
        ];
      }),
    ) as Record<SovaAgentToolServerKey, SovaAgentToolManifestServer>;

    const tools = Object.fromEntries(
      Object.entries(raw.tools ?? {}).map(([name, tool]) => [
        name,
        {
          enabled: tool.enabled ?? true,
          provider: (tool.provider ?? null) as AnalysisAgentToolProvider | null,
          server: tool.server ?? null,
          externalToolNames: tool.externalToolNames ?? [],
          description: tool.description ?? null,
        } satisfies SovaAgentToolManifestTool,
      ]),
    ) as Partial<Record<AnalysisAgentToolName, SovaAgentToolManifestTool>>;

    return {
      version: raw.version ?? 1,
      environment: raw.environment ?? "staging",
      servers,
      tools,
    };
  }

  private defaultServer(key: SovaAgentToolServerKey): SovaAgentToolManifestServer {
    const configured = this.config.agentMcpTools[key];
    return {
      enabled: configured.enabled,
      label: configured.serverName,
      transport: configured.transport as SovaAgentToolTransport,
      url: configured.url,
      command: configured.command,
      args: configured.args,
      readonlyMode: configured.readonlyMode,
      mutableOperationsEnabled: configured.mutableOperationsEnabled,
    };
  }
}
