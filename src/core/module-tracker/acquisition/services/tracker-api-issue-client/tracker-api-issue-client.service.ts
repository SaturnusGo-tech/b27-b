import { Injectable } from "@nestjs/common";
import { WorkspaceCatalogService } from "../../../../../sub-modules/workspace/workspace-catalog.service";
import type { NormalizedTrackerReference } from "../../../../../sub-modules/sources/references/types/tracker-reference/tracker-reference.types";
import { ResourceNotFoundError } from "../../../../../shared/errors/exceptions/not-found/not-found.error";
import { TrackerIssueClientPort, type TrackerScopeIssueCollection } from "../../types/tracker-issue-client/tracker-issue-client.types";

@Injectable()
export class WorkspaceIssueClientService extends TrackerIssueClientPort {
  constructor(private readonly catalog: WorkspaceCatalogService) { super(); }

  async fetchIssue(key: string) { return this.catalog.getIssue(key); }

  async fetchScopeIssueKeys(reference: NormalizedTrackerReference): Promise<TrackerScopeIssueCollection> {
    if (reference.kind !== "project") throw new ResourceNotFoundError("Workspace project");
    const { id, title, issueKeys } = this.catalog.getProject(reference.id);
    return {
      issueKeys, warnings: [],
      scopeReference: {
        id, kind: "project", key: reference.key, title, issueKeys, totalIssueKeys: issueKeys.length,
        description: "", status: null, comments: [], browserUrl: reference.browserUrl,
      },
    };
  }
}
