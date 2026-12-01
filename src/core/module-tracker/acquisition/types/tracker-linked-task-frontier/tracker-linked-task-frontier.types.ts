import type {
  TrackerIssueLink,
  TrackerIssueSnapshot,
  TrackerRelationKind,
} from "../tracker-issue/tracker-issue.types";

export type TrackerLinkedTaskFrontierDecision = Readonly<{
  selected: boolean;
  key: string;
  relation: TrackerRelationKind;
  reason: string;
  score: number;
  threshold: number;
}>;

export type TrackerLinkedTaskFrontierResult = Readonly<{
  selectedRelations: readonly TrackerIssueLink[];
  decisions: readonly TrackerLinkedTaskFrontierDecision[];
}>;

export type TrackerLinkedTaskFrontierInput = Readonly<{
  task: TrackerIssueSnapshot;
  alreadySeenKeys: ReadonlySet<string>;
  promotedCount: number;
}>;
