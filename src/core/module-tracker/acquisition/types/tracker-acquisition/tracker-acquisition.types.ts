import type { TrackerIssueComment, TrackerIssueSnapshot, TrackerRelationKind } from "../tracker-issue/tracker-issue.types";

export type TrackerTraversalRelationKind =
  | TrackerRelationKind
  | "root"
  | "project_task"
  | "portfolio_task";

export type TrackerScopeReferenceSnapshot = Readonly<{
  kind: "project" | "portfolio";
  id: string;
  key: string;
  title: string;
  description: string;
  status: string | null;
  browserUrl: string;
  issueKeys: readonly string[];
  totalIssueKeys: number;
  comments: readonly TrackerIssueComment[];
}>;

export type TrackerMissedTask = Readonly<{
  key: string;
  relation: TrackerTraversalRelationKind;
  discoveredFrom: string | null;
  code: string;
  message: string;
}>;

export type TrackerTraversalWarning = Readonly<{
  code: string;
  message: string;
  taskKey?: string;
}>;

export type TrackerTraversalFailure = Readonly<{
  code: string;
  message: string;
  retryable: boolean;
  category: string | null;
  httpStatus: number | null;
  metadata?: Readonly<Record<string, string | number | boolean | null>>;
}>;

export type TrackerTraversalProgress =
  | Readonly<{ type: "task_opening"; key: string; relation: TrackerTraversalRelationKind }>
  | Readonly<{
      type: "task_description_collected";
      key: string;
      relation: TrackerTraversalRelationKind;
      descriptionChars: number;
    }>
  | Readonly<{
      type: "task_comments_collected";
      key: string;
      relation: TrackerTraversalRelationKind;
      commentsCount: number;
      commentTextChars: number;
    }>
  | Readonly<{
      type: "task_history_collected";
      key: string;
      relation: TrackerTraversalRelationKind;
      historySignalsCount: number;
    }>
  | Readonly<{
      type: "task_links_collected";
      key: string;
      relation: TrackerTraversalRelationKind;
      linksCount: number;
      traversalLinksCount: number;
    }>
  | Readonly<{
      type: "task_link_promoted";
      key: string;
      relation: TrackerTraversalRelationKind;
      linkedKey: string;
      linkedRelation: TrackerRelationKind;
      reason: string;
      score: number;
      threshold: number;
    }>
  | Readonly<{
      type: "task_link_skipped";
      key: string;
      relation: TrackerTraversalRelationKind;
      linkedKey: string;
      linkedRelation: TrackerRelationKind;
      reason: string;
      score: number;
      threshold: number;
    }>
  | Readonly<{ type: "task_collected"; key: string; relation: TrackerTraversalRelationKind }>
  | (Readonly<{ type: "task_failed"; key: string; relation: TrackerTraversalRelationKind }> & TrackerTraversalFailure)
  | Readonly<{ type: "limit_reached"; limit: "depth" | "tasks" | "relations"; key?: string }>;

export type TrackerAcquisitionResult = Readonly<{
  scopeReferences: readonly TrackerScopeReferenceSnapshot[];
  tasks: readonly TrackerIssueSnapshot[];
  missedTasks: readonly TrackerMissedTask[];
  warnings: readonly TrackerTraversalWarning[];
  discoveredTaskKeys: readonly string[];
}>;
