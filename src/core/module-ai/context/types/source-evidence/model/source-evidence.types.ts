import type { DocumentationSourceKind } from "../../../../../../sub-modules/documentation/acquisition/types/documentation/documentation.types";

export type SourceEvidenceKind =
  | "documentation_text"
  | "tracker_title"
  | "tracker_tags"
  | "tracker_description"
  | "tracker_comment"
  | "tracker_history_signal"
  | "visual_observation";

export type SourceEvidenceSegment = Readonly<{
  evidenceId: string;
  sourceId: string;
  sourceKind: DocumentationSourceKind;
  evidenceKind: SourceEvidenceKind;
  label: string;
  quote: string;
  href: string | null;
}>;
