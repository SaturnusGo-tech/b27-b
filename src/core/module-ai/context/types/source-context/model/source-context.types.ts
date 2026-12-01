import type { BoundDocumentationSource } from "../../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type {
  TrackerMissedTask,
  TrackerScopeReferenceSnapshot,
  TrackerTraversalWarning,
} from "../../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";
import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type { SourceEvidenceSegment } from "../../source-evidence/model/source-evidence.types";

export type SourceContextWarning = Readonly<{
  code: string;
  message: string;
  sourceId?: string;
}>;

export type SourceContextIndex = Readonly<{
  primarySourceIds: readonly string[];
  usedSourceIds: readonly string[];
}>;

export type SourceContext = Readonly<{
  documentationBindings: readonly BoundDocumentationSource[];
  trackerScopeReferences: readonly TrackerScopeReferenceSnapshot[];
  trackerTasks: readonly TrackerIssueSnapshot[];
  trackerMisses: readonly TrackerMissedTask[];
  trackerWarnings: readonly TrackerTraversalWarning[];
  evidenceSegments: readonly SourceEvidenceSegment[];
  sourceIndex: SourceContextIndex;
  warnings: readonly SourceContextWarning[];
  aiContextText: string;
  assembledAt: string;
}>;
