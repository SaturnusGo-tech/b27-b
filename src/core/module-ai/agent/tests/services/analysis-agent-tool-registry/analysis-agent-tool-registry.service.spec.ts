import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { AnalysisAgentToolRegistryService } from "../../../services/analysis-agent-tool-registry/analysis-agent-tool-registry.service";
import { SovaAgentToolManifestService } from "../../../../agent-tools/services/sova-agent-tool-manifest/sova-agent-tool-manifest.service";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";

describe("SOVA agent tools manifest", () => {
  it("uses the YAML manifest as the MCP tool availability source", () => {
    const manifestPath = writeManifest(`
version: 1
environment: test
servers:
  tracker:
    enabled: true
    label: Test Tracker MCP
    transport: streamable_http
    url: http://tracker-mcp.test/mcp
  tms:
    enabled: true
    label: Test TMS MCP
    transport: stdio
    command: /opt/tms-mcp
tools:
  tracker_mcp_issue_reader:
    enabled: true
    provider: mcp_server
    server: tracker
    externalToolNames:
      - GetIssue
    description: Test manifest Tracker reader.
  tms_mcp_test_cases_publication:
    enabled: false
    provider: mcp_server
    server: tms
    externalToolNames:
      - bulk_create_test_case
`);
    const config = makeConfig(manifestPath);
    const manifest = new SovaAgentToolManifestService(config);
    const registry = new AnalysisAgentToolRegistryService(config, manifest);

    expect(registry.get("tracker_mcp_issue_reader")).toMatchObject({
      description: "Test manifest Tracker reader.",
      externalToolNames: ["GetIssue"],
    });
    expect(registry.list().map((tool) => tool.name)).toContain(
      "tracker_mcp_issue_reader",
    );
    expect(registry.list().map((tool) => tool.name)).not.toContain(
      "tms_mcp_test_cases_publication",
    );
    expect(registry.list().map((tool) => tool.name)).not.toContain(
      "figma_mcp_design_reader",
    );
  });
});

function writeManifest(body: string): string {
  const dir = mkdtempSync(join(tmpdir(), "sova-agent-tools-"));
  const path = join(dir, "tools.yml");
  writeFileSync(path, body, "utf8");
  return path;
}

function makeConfig(manifestPath: string): AppConfigService {
  const server = {
    enabled: true,
    serverName: "test",
    transport: "internal_boundary",
    url: null,
    command: null,
    args: [],
    readonlyMode: false,
    mutableOperationsEnabled: true,
  } as const;

  return {
    agentMcpTools: {
      enabled: true,
      manifestPath,
      manifestRequired: true,
      tracker: server,
      wiki: server,
      tms: server,
      figma: { ...server, enabled: false },
      miro: { ...server, enabled: false },
      devtools: { ...server, enabled: false },
      vlm: { ...server, enabled: false },
    },
  } as unknown as AppConfigService;
}
