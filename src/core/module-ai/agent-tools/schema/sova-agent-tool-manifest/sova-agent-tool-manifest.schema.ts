import { z } from "zod";

import type {
  SovaAgentToolServerKey,
} from "../../types/sova-agent-tool-manifest/sova-agent-tool-manifest.types";

export const SOVA_AGENT_TOOL_SERVER_KEYS = [
  "tracker",
  "wiki",
  "tms",
  "figma",
  "miro",
  "devtools",
  "vlm",
] as const satisfies readonly SovaAgentToolServerKey[];

const toolProviderSchema = z.enum([
  "sova_internal",
  "mcp_server",
  "browser",
  "model",
]);

const transportSchema = z.enum([
  "internal_boundary",
  "stdio",
  "streamable_http",
]);

const serverSchema = z.object({
  enabled: z.boolean().optional(),
  label: z.string().trim().min(1).optional(),
  transport: transportSchema.optional(),
  url: z.string().trim().min(1).nullable().optional(),
  command: z.string().trim().min(1).nullable().optional(),
  args: z.array(z.string()).optional(),
  readonlyMode: z.boolean().optional(),
  mutableOperationsEnabled: z.boolean().optional(),
});

const toolSchema = z.object({
  enabled: z.boolean().optional(),
  provider: toolProviderSchema.nullable().optional(),
  server: z.enum(SOVA_AGENT_TOOL_SERVER_KEYS).nullable().optional(),
  externalToolNames: z.array(z.string().trim().min(1)).optional(),
  description: z.string().trim().min(1).nullable().optional(),
});

export const sovaAgentToolManifestSchema = z.object({
  version: z.number().int().positive().optional(),
  environment: z.string().trim().min(1).optional(),
  servers: z.record(z.enum(SOVA_AGENT_TOOL_SERVER_KEYS), serverSchema).optional(),
  tools: z.record(z.string().trim().min(1), toolSchema).optional(),
});

export type SovaAgentToolRawManifest = z.infer<
  typeof sovaAgentToolManifestSchema
>;
