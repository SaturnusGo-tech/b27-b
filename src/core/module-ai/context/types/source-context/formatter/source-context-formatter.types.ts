import type { BoundDocumentationSource } from "../../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type { TrackerScopeReferenceSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";
import type { TrackerIssueSnapshot } from "../../../../../module-tracker/acquisition/types/tracker-issue/tracker-issue.types";
import type { SourceEvidenceSegment } from "../../source-evidence/model/source-evidence.types";

export type FormatSourceContextInput = Readonly<{
  documentationBindings: readonly BoundDocumentationSource[];
  scopeReferences: readonly TrackerScopeReferenceSnapshot[];
  trackerTasks: readonly TrackerIssueSnapshot[];
  evidenceSegments: readonly SourceEvidenceSegment[];
  maxChars: number;
}>;

export type FormatSourceContextResult = Readonly<{
  text: string;
  wasTruncated: boolean;
}>;
