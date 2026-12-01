import type {
  TrackerTraversalProgress,
  TrackerTraversalRelationKind,
} from "../tracker-acquisition/tracker-acquisition.types";

export type TrackerTraversalNode = Readonly<{
  key: string;
  depth: number;
  relation: TrackerTraversalRelationKind;
  discoveredFrom: string | null;
  traverseChildTasks: boolean;
  allowLinkedTaskPromotion: boolean;
  browserUrlBase: string;
}>;

export type TrackerTraversalProgressHandler = (
  event: TrackerTraversalProgress,
) => Promise<void> | void;
