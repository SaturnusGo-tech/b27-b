import { TrackerGraphTraversalService } from "../../../services/tracker-graph-traversal/tracker-graph-traversal.service";
import { TrackerLinkedTaskFrontierService } from "../../../services/tracker-linked-task-frontier/tracker-linked-task-frontier.service";
import type { TrackerIssueSnapshot } from "../../../types/tracker-issue/tracker-issue.types";
import type { TrackerRelationKind } from "../../../types/tracker-issue/tracker-issue.types";
import type { NormalizedTrackerReference } from "../../../../../../sub-modules/sources/references/types/tracker-reference/tracker-reference.types";
import { TrackerReferenceNormalizerService } from "../../../../../../sub-modules/sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service";
import {
  TrackerIssueClientPort,
  type TrackerScopeIssueCollection,
} from "../../../types/tracker-issue-client/tracker-issue-client.types";
import type { TrackerTraversalProgress } from "../../../types/tracker-acquisition/tracker-acquisition.types";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";

describe("TrackerGraphTraversalService", () => {
  it("normalizes project page URLs into project scope references", () => {
    const [reference] = new TrackerReferenceNormalizerService().normalizeAll([
      {
        reference: "/api/workspace/projects/demo",
        includeChildTasks: true,
      },
    ]);

    expect(reference).toMatchObject({
      kind: "project",
      key: "PROJECT:demo",
      id: "demo",
      canonicalId: "tracker:project:demo",
      browserUrl: "/api/workspace/projects/demo",
    });
  });

  it("keeps ordinary Tracker issue references backward compatible", () => {
    const [reference] = new TrackerReferenceNormalizerService().normalizeAll([
      {
        reference: "example-1",
        includeChildTasks: true,
      },
    ]);

    expect(reference).toMatchObject({
      kind: "issue",
      key: "EXAMPLE-1",
      id: "EXAMPLE-1",
      canonicalId: "tracker:EXAMPLE-1",
      browserUrl: "/api/workspace/issues/EXAMPLE-1",
    });
  });

  it("reads the root scope and bounded nested child tasks", async () => {
    const client = new InMemoryTrackerIssueClient([
      issue("ROOT-1", ["CHILD-1", "CHILD-2", "CHILD-3"]),
      issue("CHILD-1", ["GRAND-1"]),
      issue("CHILD-2"),
      issue("CHILD-3"),
      issue("GRAND-1"),
    ]);
    const service = makeService(
      {
        maxTraversalDepth: 0,
        maxTasksPerSession: 1,
        maxRelatedTasksPerNode: 1,
      },
      client,
    );
    const progress: TrackerTraversalProgress[] = [];

    const result = await service.collect(
      [trackerIssueReference("ROOT-1")],
      (event) => {
        progress.push(event);
      },
    );

    expect(result.tasks.map((task) => task.key)).toEqual([
      "ROOT-1",
      "CHILD-1",
      "CHILD-2",
      "CHILD-3",
      "GRAND-1",
    ]);
    expect(result.warnings).toEqual([]);
    expect(progress.filter((event) => event.type === "limit_reached")).toEqual(
      [],
    );
    expect(progress).toContainEqual({
      type: "task_description_collected",
      key: "ROOT-1",
      relation: "root",
      descriptionChars: 0,
    });
    expect(progress).toContainEqual({
      type: "task_comments_collected",
      key: "ROOT-1",
      relation: "root",
      commentsCount: 0,
      commentTextChars: 0,
    });
    expect(progress).toContainEqual({
      type: "task_history_collected",
      key: "ROOT-1",
      relation: "root",
      historySignalsCount: 0,
    });
    expect(progress).toContainEqual({
      type: "task_links_collected",
      key: "ROOT-1",
      relation: "root",
      linksCount: 3,
      traversalLinksCount: 3,
    });
    expect(progress).toContainEqual({
      type: "task_links_collected",
      key: "CHILD-1",
      relation: "child",
      linksCount: 1,
      traversalLinksCount: 1,
    });
  });

  it("keeps the scope bounded to useful nested relations and avoids cycles", async () => {
    const client = new InMemoryTrackerIssueClient([
      issueWithRelations("ROOT-1", [
        ["INTERNAL-EPIC-1", "epic"],
        ["BUG-1", "related"],
        ["PARENT-1", "parent"],
      ]),
      issueWithRelations("INTERNAL-EPIC-1", [
        ["TASK-1", "child"],
        ["ROOT-1", "related"],
      ]),
      issueWithRelations("BUG-1", [
        ["TASK-2", "related"],
        ["ROOT-1", "related"],
      ]),
      issue("TASK-1"),
      issue("TASK-2"),
      issue("PARENT-1"),
    ]);
    const service = makeService({
      maxTraversalDepth: 50,
      maxTasksPerSession: 10_000,
      maxRelatedTasksPerNode: 5_000,
    }, client);

    const result = await service.collect(
      [trackerIssueReference("ROOT-1")],
      () => undefined,
    );

    expect(result.tasks.map((task) => task.key)).toEqual([
      "ROOT-1",
      "INTERNAL-EPIC-1",
      "BUG-1",
      "TASK-1",
    ]);
    expect(result.tasks.map((task) => task.key)).not.toContain("PARENT-1");
    expect(result.tasks.map((task) => task.key)).not.toContain("TASK-2");
  });

  it("includes direct related links from the root scope without expanding them recursively", async () => {
    const client = new InMemoryTrackerIssueClient([
      issueWithRelations("ROOT-1", [
        ["CHILD-1", "child"],
        ["RELATED-1", "related"],
      ]),
      issue("CHILD-1"),
      issueWithRelations("RELATED-1", [["DEEP-RELATED-1", "related"]]),
      issue("DEEP-RELATED-1"),
    ]);
    const service = makeService({
      maxTraversalDepth: 50,
      maxTasksPerSession: 10_000,
      maxRelatedTasksPerNode: 5_000,
      maxPromotedLinkedTasks: 4,
      maxPromotedLinkedTasksPerNode: 2,
      linkedTaskPromotionMinScore: 4,
    }, client);
    const progress: TrackerTraversalProgress[] = [];

    const result = await service.collect(
      [trackerIssueReference("ROOT-1")],
      (event) => {
        progress.push(event);
      },
    );

    expect(result.tasks.map((task) => task.key)).toEqual([
      "ROOT-1",
      "CHILD-1",
      "RELATED-1",
    ]);
    expect(result.tasks.map((task) => task.key)).not.toContain("DEEP-RELATED-1");
    expect(progress).toContainEqual({
      type: "task_links_collected",
      key: "ROOT-1",
      relation: "root",
      linksCount: 2,
      traversalLinksCount: 2,
    });
  });

  it("promotes important links from direct child tasks without expanding promoted tasks recursively", async () => {
    const client = new InMemoryTrackerIssueClient([
      issueWithRelations("ROOT-1", [["CHILD-1", "child"]]),
      issueWithRelations("CHILD-1", [
        ["BLOCKER-1", "blocked_by"],
        ["RANDOM-1", "related"],
      ]),
      issueWithRelations("BLOCKER-1", [["DEEP-1", "blocked_by"]]),
      issue("RANDOM-1"),
      issue("DEEP-1"),
    ]);
    const service = makeService({
      maxTraversalDepth: 50,
      maxTasksPerSession: 10_000,
      maxRelatedTasksPerNode: 5_000,
      maxPromotedLinkedTasks: 4,
      maxPromotedLinkedTasksPerNode: 2,
      linkedTaskPromotionMinScore: 4,
    }, client);
    const progress: TrackerTraversalProgress[] = [];

    const result = await service.collect(
      [trackerIssueReference("ROOT-1")],
      (event) => {
        progress.push(event);
      },
    );

    expect(result.tasks.map((task) => task.key)).toEqual([
      "ROOT-1",
      "CHILD-1",
      "BLOCKER-1",
    ]);
    expect(result.tasks.map((task) => task.key)).not.toContain("RANDOM-1");
    expect(result.tasks.map((task) => task.key)).not.toContain("DEEP-1");
    expect(progress).toContainEqual(expect.objectContaining({
      type: "task_link_promoted",
      key: "CHILD-1",
      linkedKey: "BLOCKER-1",
      linkedRelation: "blocked_by",
    }));
  });

  it("expands a project scope into Tracker tasks before running the normal issue traversal", async () => {
    const client = new InMemoryTrackerIssueClient(
      [
        issueWithRelations("PROJECT-1", [["PROJECT-2", "child"]]),
        issue("PROJECT-2"),
      ],
      {
        "PROJECT:demo": ["PROJECT-1"],
      },
    );
    const service = makeService({
      maxTraversalDepth: 50,
      maxTasksPerSession: 10_000,
      maxRelatedTasksPerNode: 5_000,
    }, client);

    const result = await service.collect(
      [trackerProjectReference("demo")],
      () => undefined,
    );

    expect(result.scopeReferences).toHaveLength(1);
    expect(result.scopeReferences[0]?.issueKeys).toEqual(["PROJECT-1"]);
    expect(result.tasks.map((task) => task.key)).toEqual([
      "PROJECT-1",
      "PROJECT-2",
    ]);
    expect(result.discoveredTaskKeys).toEqual([
      "PROJECT:demo",
      "PROJECT-1",
      "PROJECT-2",
    ]);
  });
});

class InMemoryTrackerIssueClient extends TrackerIssueClientPort {
  private readonly issues: ReadonlyMap<string, TrackerIssueSnapshot>;
  private readonly scopes: ReadonlyMap<string, readonly string[]>;

  constructor(
    issues: readonly TrackerIssueSnapshot[],
    scopes: Readonly<Record<string, readonly string[]>> = {},
  ) {
    super();
    this.issues = new Map(issues.map((item) => [item.key, item]));
    this.scopes = new Map(Object.entries(scopes));
  }

  async fetchIssue(issueKey: string): Promise<TrackerIssueSnapshot> {
    const issue = this.issues.get(issueKey);
    if (!issue) {
      throw new Error(`Unexpected issue ${issueKey}`);
    }

    return issue;
  }

  async fetchScopeIssueKeys(
    reference: NormalizedTrackerReference,
  ): Promise<TrackerScopeIssueCollection> {
    const issueKeys = this.scopes.get(reference.key) ?? [];

    return {
      scopeReference: {
        kind: reference.kind === "portfolio" ? "portfolio" : "project",
        id: reference.id,
        key: reference.key,
        title: reference.key,
        description: "",
        status: null,
        browserUrl: reference.browserUrl,
        issueKeys,
        totalIssueKeys: issueKeys.length,
        comments: [],
      },
      issueKeys,
      warnings: [],
    };
  }
}

function trackerIssueReference(key: string): NormalizedTrackerReference {
  return {
    input: key,
    kind: "issue",
    key,
    id: key,
    canonicalId: `tracker:${key}`,
    includeChildTasks: true,
    browserUrlBase: "https://tracker.example.test",
    browserUrl: `https://tracker.example.test/${key}`,
  };
}

function trackerProjectReference(id: string): NormalizedTrackerReference {
  return {
    input: id,
    kind: "project",
    key: `PROJECT:${id}`,
    id,
    canonicalId: `tracker:project:${id}`,
    includeChildTasks: true,
    browserUrlBase: "https://tracker.example.test",
    browserUrl: `https://tracker.example.test/pages/projects/${id}/issues`,
  };
}

function makeConfig(
  limits: Partial<Readonly<{
    maxTraversalDepth: number;
    maxTasksPerSession: number;
    maxRelatedTasksPerNode: number;
    maxPromotedLinkedTasks: number;
    maxPromotedLinkedTasksPerNode: number;
    linkedTaskPromotionMinScore: number;
  }>>,
): AppConfigService {
  return {
    analysisLimits: {
      maxTrackerReferences: 1,
      maxTraversalDepth: 50,
      maxTasksPerSession: 10_000,
      maxRelatedTasksPerNode: 5_000,
      maxPromotedLinkedTasks: 12,
      maxPromotedLinkedTasksPerNode: 3,
      linkedTaskPromotionMinScore: 4,
      maxSourceContextChars: 240_000,
      ...limits,
    },
  } as AppConfigService;
}

function makeService(
  limits: Parameters<typeof makeConfig>[0],
  client: TrackerIssueClientPort,
): TrackerGraphTraversalService {
  const config = makeConfig(limits);
  return new TrackerGraphTraversalService(
    config,
    client,
    new TrackerLinkedTaskFrontierService(config),
  );
}

function issue(
  key: string,
  childKeys: readonly string[] = [],
): TrackerIssueSnapshot {
  return issueWithRelations(
    key,
    childKeys.map((childKey) => [childKey, "child"] as const),
  );
}

function issueWithRelations(
  key: string,
  relations: readonly (readonly [string, TrackerRelationKind])[] = [],
): TrackerIssueSnapshot {
  return {
    sourceId: `tracker:${key}`,
    key,
    title: key,
    browserUrl: null,
    description: "",
    status: "Open",
    priority: null,
    issueType: "Task",
    tags: [],
    parentKey: null,
    epicKey: null,
    links: relations.map(([linkedKey, relation]) => ({
      key: linkedKey,
      relation,
    })),
    comments: [],
    attachments: [],
    historySignals: [],
    createdAt: null,
    updatedAt: null,
  };
}
