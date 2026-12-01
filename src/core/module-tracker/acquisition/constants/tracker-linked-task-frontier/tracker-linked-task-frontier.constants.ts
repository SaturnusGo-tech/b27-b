import type { TrackerRelationKind } from "../../types/tracker-issue/tracker-issue.types";

export const TRACKER_HIGH_VALUE_LINK_RELATIONS = new Set<TrackerRelationKind>([
  "blocks",
  "blocked_by",
  "depends_on",
]);

export const TRACKER_MEDIUM_VALUE_LINK_RELATIONS = new Set<TrackerRelationKind>([
  "child",
  "epic",
  "duplicates",
]);

export const TRACKER_LINK_FRONTIER_RISK_KEYWORDS = [
  "block",
  "blocked",
  "dependency",
  "depends",
  "api",
  "contract",
  "schema",
  "release",
  "payment",
  "refund",
  "receipt",
  "fiscal",
  "security",
  "rollback",
  "блок",
  "завис",
  "api",
  "контракт",
  "схем",
  "релиз",
  "платеж",
  "возврат",
  "чек",
  "фискал",
  "безопас",
  "откат",
] as const;
