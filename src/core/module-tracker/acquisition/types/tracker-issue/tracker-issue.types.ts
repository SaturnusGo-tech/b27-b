export type TrackerRelationKind =
  | "parent"
  | "child"
  | "epic"
  | "related"
  | "blocks"
  | "blocked_by"
  | "depends_on"
  | "duplicates";

export type TrackerIssueLink = Readonly<{
  key: string;
  relation: TrackerRelationKind;
}>;

export type TrackerIssueComment = Readonly<{
  author: string | null;
  text: string;
  createdAt: string | null;
}>;

export type TrackerIssueAttachment = Readonly<{
  id: string | null;
  name: string;
  url: string;
  contentType: string | null;
  size: number | null;
}>;

export type TrackerIssueHistorySignalSeverity = "critical" | "high" | "medium" | "low";

export type TrackerIssueHistorySignal = Readonly<{
  id: string | null;
  author: string | null;
  updatedAt: string | null;
  field: string;
  from: string | null;
  to: string | null;
  summary: string;
  riskReason: string;
  severity: TrackerIssueHistorySignalSeverity;
}>;

export type TrackerIssueSnapshot = Readonly<{
  sourceId: string;
  key: string;
  title: string;
  browserUrl: string | null;
  description: string;
  status: string | null;
  priority: string | null;
  issueType: string | null;
  tags: readonly string[];
  parentKey: string | null;
  epicKey: string | null;
  links: readonly TrackerIssueLink[];
  comments: readonly TrackerIssueComment[];
  attachments: readonly TrackerIssueAttachment[];
  historySignals: readonly TrackerIssueHistorySignal[];
  createdAt: string | null;
  updatedAt: string | null;
}>;
