import { Module } from "@nestjs/common";

import { TrackerIssueClientPort } from "./types/tracker-issue-client/tracker-issue-client.types";
import { WorkspaceIssueClientService } from "./services/tracker-api-issue-client/tracker-api-issue-client.service";
import { TrackerGraphTraversalService } from "./services/tracker-graph-traversal/tracker-graph-traversal.service";
import { TrackerLinkedTaskFrontierService } from "./services/tracker-linked-task-frontier/tracker-linked-task-frontier.service";

@Module({
  providers: [
    TrackerLinkedTaskFrontierService,
    WorkspaceIssueClientService,
    { provide: TrackerIssueClientPort, useExisting: WorkspaceIssueClientService },
    TrackerGraphTraversalService,
  ],
  exports: [TrackerGraphTraversalService, TrackerIssueClientPort],
})
export class TrackerAcquisitionModule {}
