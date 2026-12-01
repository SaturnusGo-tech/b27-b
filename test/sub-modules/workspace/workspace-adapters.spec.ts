import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { AppConfigService } from "../../../src/shared/config/services/app-config/app-config.service";
import { WorkspaceCatalogService } from "../../../src/sub-modules/workspace/workspace-catalog.service";
import type { WorkspaceExportsService } from "../../../src/sub-modules/workspace/workspace-exports.service";
import { TmsPublicationService } from "../../../src/core/module-test-management/tms-boundary/services/tms-publication/tms-publication.service";
import type { TestCasesArtifact } from "../../../src/core/module-ai/analysis/types/test-cases/test-cases.types";
import { WikiApiClientService } from "../../../src/sub-modules/wiki/services/wiki-api-client/wiki-api-client.service";
import { WikiSlugPolicyService } from "../../../src/sub-modules/wiki/services/wiki-slug-policy/wiki-slug-policy.service";

describe("workspace adapters", () => {
  const config = {
    workspace: { catalogPath: null },
    tms: { publicationEnabled: true, projectId: "demo" },
  } as unknown as AppConfigService;

  it("loads the demo and rejects unknown issue references in a custom catalog", () => {
    const demo = new WorkspaceCatalogService(config);
    expect(demo.getProject("demo").issueKeys).toContain(demo.getIssue("sova-1").key);
    const dir = mkdtempSync(join(tmpdir(), "sova-catalog-"));
    try {
      const path = join(dir, "catalog.json");
      writeFileSync(path, JSON.stringify({ projects: [{ id: "a", title: "A", issueKeys: ["A-1"] }], issues: [] }));
      expect(() => new WorkspaceCatalogService({ workspace: { catalogPath: path } } as AppConfigService))
        .toThrow("valid projects, issues and references");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exports the generated test cases under the session owner and stable scope key", async () => {
    const store = { owner: jest.fn().mockResolvedValue("alice"), save: jest.fn().mockResolvedValue({ id: "7" }) };
    const service = new TmsPublicationService(config, store as unknown as WorkspaceExportsService);
    const cases: TestCasesArtifact["cases"] = [{
      id: "CASE-1", title: "Export rows", objective: "Verify row content", preconditions: [],
      steps: [{ action: "Export", expectedResult: "CSV contains every selected row" }],
      priority: "medium", testType: "functional", sourceIds: ["tracker:A-1"],
    }];
    const input = { sessionId: "session", scopeId: "scope", rootKey: "A-1", artifact: { cases } };
    const receipt = await service.publishGenerated(input);
    expect(store.owner).toHaveBeenCalledWith("session");
    expect(store.save).toHaveBeenCalledWith("alice", "test_cases", "session:scope", "A-1", {
      sessionId: "session", scopeId: "scope", sourceIssueKey: "A-1", cases,
    });
    expect(receipt).toMatchObject({ status: "created", testCasesPath: "/api/workspace/exports/7", createdTestCaseIds: ["CASE-1"] });
    expect((await service.publishGenerated({ ...input, artifact: null })).status).toBe("skipped");
    expect(store.save).toHaveBeenCalledTimes(1);
  });

  it("looks up the document owner before updating and preserves the stored content on an ID mismatch", async () => {
    const store = {
      owner: jest.fn().mockResolvedValue("bob"), get: jest.fn().mockResolvedValue({ kind: "issue", resource_key: "docs/example" }),
      save: jest.fn(),
    };
    const service = new WikiApiClientService(store as unknown as WorkspaceExportsService, new WikiSlugPolicyService(config));
    await expect(service.updatePage("2", { slug: "docs/example", body: "Example", title: "Example" }, "session"))
      .rejects.toMatchObject({ httpStatus: 404 });
    expect(store.get).toHaveBeenCalledWith("2", "bob");
    expect(store.save).not.toHaveBeenCalled();
  });
});
