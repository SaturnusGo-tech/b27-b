import { DocumentationLinkDiscoveryService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-link-discovery/documentation-link-discovery.service";
import { DocumentationSourceClassifierService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-source-classifier/documentation-source-classifier.service";
import type { AppConfigService } from "../../../src/shared/config/services/app-config/app-config.service";
import type { DocumentationLinkTextSource } from "../../../src/sub-modules/documentation/acquisition/types/documentation-link/documentation-link.types";

describe("DocumentationLinkDiscoveryService", () => {
  it("selects a useful documentation link from a Tracker description", () => {
    const service = makeService();

    const result = service.discoverFollowUpBindings({
      sources: [
        textSource({
          text: "Цель: пробивать фискальные чеки через PSP. См. [PSP API спецификацию](https://docs.example.org/psp/api/receipts#create).",
        }),
      ],
      existingBindings: [],
    });

    expect(result.bindings).toHaveLength(1);
    expect(result.bindings[0]).toMatchObject({
      documentationUrl: "https://docs.example.org/psp/api/receipts",
      sourceKind: "generic",
      sourceRole: "follow_up",
      discoveryOrigin: "tracker_description",
      trackerKey: "EXAMPLE-1",
    });
    expect(result.decisions.find((decision) => decision.selected)).toMatchObject({
      selected: true,
      origin: "tracker_description",
    });
  });

  it("does not follow weak comment links by default", () => {
    const service = makeService();

    const result = service.discoverFollowUpBindings({
      sources: [
        textSource({
          origin: "tracker_comment",
          sourceId: "tracker:EXAMPLE-1:comment:1",
          text: "Посмотрите локальную заметку https://docs.example.org/users/me/random",
        }),
      ],
      existingBindings: [],
    });

    expect(result.bindings).toEqual([]);
    expect(result.decisions.every((decision) => !decision.selected)).toBe(true);
  });

  it("keeps the selected links bounded and deduplicated", () => {
    const service = makeService({
      linkFollowMaxPerScope: 2,
    });

    const result = service.discoverFollowUpBindings({
      sources: [
        textSource({
          text: [
            "API: https://docs.example.org/payments/api/contracts",
            "OpenAPI: https://docs.example.org/payments/openapi/schema",
            "Receipts: https://docs.example.org/payments/api/receipts",
            "Duplicate with hash: https://docs.example.org/payments/api/contracts#section",
          ].join("\n"),
        }),
      ],
      existingBindings: [],
    });

    expect(result.bindings).toHaveLength(2);
    expect(new Set(result.bindings.map((binding) => binding.documentationUrl)).size).toBe(2);
  });
});

function makeService(
  overrides: Partial<AppConfigService["documentLimits"]> = {},
): DocumentationLinkDiscoveryService {
  const documentLimits: AppConfigService["documentLimits"] = {
    requestTimeoutMs: 30_000,
    maxRedirects: 4,
    maxBytes: 1_200_000,
    maxTextChars: 120_000,
    allowHttpUrls: false,
    fetchMaxAttempts: 2,
    fetchRetryBaseDelayMs: 750,
    linkFollowEnabled: true,
    linkFollowMaxPerScope: 3,
    linkFollowMaxCandidatesPerSource: 12,
    linkFollowMinScore: 4,
    linkFollowCommentMinScore: 7,
    ...overrides,
  };

  return new DocumentationLinkDiscoveryService(
    { documentLimits } as AppConfigService,
    new DocumentationSourceClassifierService(),
  );
}

function textSource(
  overrides: Partial<DocumentationLinkTextSource> = {},
): DocumentationLinkTextSource {
  return {
    origin: "tracker_description",
    sourceId: "tracker:EXAMPLE-1:description",
    trackerKey: "EXAMPLE-1",
    trackerSourceId: "tracker:EXAMPLE-1",
    trackerReference: "https://issues.example.org/EXAMPLE-1",
    baseUrl: "https://issues.example.org/EXAMPLE-1",
    text: "",
    ...overrides,
  };
}
