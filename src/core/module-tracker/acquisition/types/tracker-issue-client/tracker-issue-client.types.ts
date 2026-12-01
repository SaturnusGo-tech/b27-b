import type { NormalizedTrackerReference } from "../../../../../sub-modules/sources/references/types/tracker-reference/tracker-reference.types";
import type {
  TrackerScopeReferenceSnapshot,
  TrackerTraversalWarning,
} from "../tracker-acquisition/tracker-acquisition.types";
import type { TrackerIssueSnapshot } from "../tracker-issue/tracker-issue.types";

export type TrackerScopeIssueCollection = Readonly<{
  scopeReference: TrackerScopeReferenceSnapshot;
  issueKeys: readonly string[];
  warnings: readonly TrackerTraversalWarning[];
}>;

export abstract class TrackerIssueClientPort {
  abstract fetchIssue(issueKey: string): Promise<TrackerIssueSnapshot>;

  abstract fetchScopeIssueKeys(
    reference: NormalizedTrackerReference,
  ): Promise<TrackerScopeIssueCollection>;
}
