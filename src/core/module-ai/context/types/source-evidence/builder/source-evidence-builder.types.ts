import type { BoundDocumentationSource } from "../../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type {
  SourceEvidenceKind,
  SourceEvidenceSegment,
} from "../model/source-evidence.types";

export type BuildSourceEvidenceSegmentsInput = Readonly<{
  documentationBindings: readonly BoundDocumentationSource[];
  trackerTasks: readonly TrackerIssueSnapshot[];
}>;

export type BuildSourceEvidenceSegmentInput = Readonly<{
  sourceId: string;
  sourceKind: SourceEvidenceSegment["sourceKind"];
  evidenceKind: SourceEvidenceKind;
  label: string;
  href: string | null;
  text: string;
}>;
