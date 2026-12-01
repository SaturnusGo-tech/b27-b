import type {
  AnalysisAgentToolName,
  AnalysisAgentToolProvider,
} from "../../../agent/types/analysis-agent/analysis-agent.types";

export type SovaAgentToolTransport =
  | "internal_boundary"
  | "stdio"
  | "streamable_http";

export type SovaAgentToolServerKey =
  | "tracker"
  | "wiki"
  | "tms"
  | "figma"
  | "miro"
  | "devtools"
  | "vlm";

export type SovaAgentToolManifestServer = Readonly<{
  enabled: boolean;
  label: string;
  transport: SovaAgentToolTransport;
  url: string | null;
  command: string | null;
  args: readonly string[];
  readonlyMode: boolean;
  mutableOperationsEnabled: boolean;
}>;

export type SovaAgentToolManifestTool = Readonly<{
  enabled: boolean;
  provider: AnalysisAgentToolProvider | null;
  server: SovaAgentToolServerKey | null;
  externalToolNames: readonly string[];
  description: string | null;
}>;

export type SovaAgentToolManifest = Readonly<{
  version: number;
  environment: string;
  servers: Readonly<Record<SovaAgentToolServerKey, SovaAgentToolManifestServer>>;
  tools: Readonly<Partial<Record<AnalysisAgentToolName, SovaAgentToolManifestTool>>>;
}>;
