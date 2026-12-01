import type { DocumentationSourceKind } from "../../../../../sub-modules/documentation/acquisition/types/documentation/documentation.types";
import type { SourceEvidenceRole } from "../../../context/types/source-evidence-role/source-evidence-role.types";

export type RequirementsEvidenceClaim = Readonly<{
  evidenceId: string;
}>;

export type RequirementsEvidenceKind =
  | "documentation_text"
  | "tracker_title"
  | "tracker_tags"
  | "tracker_description"
  | "tracker_comment"
  | "tracker_history_signal"
  | "visual_observation";

export type RequirementsEvidenceReference = Readonly<{
  evidenceId: string;
  sourceId: string;
  sourceKind: DocumentationSourceKind;
  evidenceKind: RequirementsEvidenceKind;
  evidenceRole: SourceEvidenceRole;
  label: string;
  quote: string;
  href: string | null;
  deepLinkUrl: string | null;
}>;

export type RequirementsEvidenceReferenceIndex = ReadonlyMap<
  string,
  RequirementsEvidenceReference
>;
