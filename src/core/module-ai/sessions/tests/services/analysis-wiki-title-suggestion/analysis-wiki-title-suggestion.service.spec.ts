import { AnalysisWikiTitleSuggestionService } from "../../../services/analysis-wiki-title-suggestion/analysis-wiki-title-suggestion.service";
import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type { TrackerReferenceNormalizerService } from "../../../../../../sub-modules/sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service";
import type { TrackerIssueClientPort } from "../../../../../module-tracker/acquisition/types/tracker-issue-client/tracker-issue-client.types";

describe("AnalysisWikiTitleSuggestionService", () => {
  it("suggests a Wiki title from the root Tracker issue title", async () => {
    const service = createService({
      fetchIssue: jest.fn(async () =>
        issue(
          "EXAMPLE-304",
          "В: EXAMPLE-304: [Подписка] Сделать сториз",
        ),
      ),
    });

    await expect(
      service.suggest({
        trackerReferences: [{ reference: "EXAMPLE-304", includeChildTasks: true }],
        language: "ru",
      }),
    ).resolves.toEqual({
      title: "Подписка: Сделать сториз — документация SOVA",
      sourceTaskKey: "EXAMPLE-304",
      sourceTaskTitle: "В: EXAMPLE-304: [Подписка] Сделать сториз",
      source: "tracker",
    });
  });

  it("keeps the helper usable when Tracker title fetch fails", async () => {
    const service = createService({
      fetchIssue: jest.fn(async () => {
        throw new Error("Tracker unavailable");
      }),
    });

    await expect(
      service.suggest({
        trackerReferences: [{ reference: "EXAMPLE-304", includeChildTasks: true }],
        language: "ru",
      }),
    ).resolves.toEqual({
      title: "Документация SOVA по задаче EXAMPLE-304",
      sourceTaskKey: "EXAMPLE-304",
      sourceTaskTitle: null,
      source: "fallback",
    });
  });
});

function createService(
  tracker: Pick<TrackerIssueClientPort, "fetchIssue">,
): AnalysisWikiTitleSuggestionService {
  const normalizer = {
    normalizeAll: jest.fn(() => [
      {
        input: "EXAMPLE-304",
        key: "EXAMPLE-304",
        canonicalId: "tracker:EXAMPLE-304",
        includeChildTasks: true,
        browserUrlBase: "https://issues.example.org",
      },
    ]),
  } as unknown as TrackerReferenceNormalizerService;

  return new AnalysisWikiTitleSuggestionService(
    normalizer,
    tracker as TrackerIssueClientPort,
  );
}

function issue(key: string, title: string): TrackerIssueSnapshot {
  return {
    sourceId: `tracker:${key}`,
    key,
    title,
    browserUrl: null,
    description: "",
    status: null,
    priority: null,
    issueType: null,
    tags: [],
    parentKey: null,
    epicKey: null,
    links: [],
    comments: [],
    attachments: [],
    historySignals: [],
    createdAt: null,
    updatedAt: null,
  };
}
