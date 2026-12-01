import type { DocumentationSourceKind } from "../documentation/documentation.types";
import type { NormalizedDocumentationBinding } from "../documentation-binding/documentation-binding.types";

export type DocumentationLinkOrigin =
  | "tracker_description"
  | "tracker_comment"
  | "documentation_source";

export type DocumentationLinkTextSource = Readonly<{
  origin: DocumentationLinkOrigin;
  sourceId: string;
  trackerKey: string;
  trackerSourceId: string;
  trackerReference: string;
  baseUrl: string | null;
  text: string;
}>;

export type DocumentationLinkDecision = Readonly<{
  selected: boolean;
  url: string;
  sourceKind: DocumentationSourceKind;
  trackerKey: string;
  parentSourceId: string;
  origin: DocumentationLinkOrigin;
  reason: string;
  score: number;
  threshold: number;
  sourceId: string | null;
}>;

export type DocumentationLinkDiscoveryInput = Readonly<{
  sources: readonly DocumentationLinkTextSource[];
  existingBindings: readonly NormalizedDocumentationBinding[];
}>;

export type DocumentationLinkDiscoveryResult = Readonly<{
  bindings: readonly NormalizedDocumentationBinding[];
  decisions: readonly DocumentationLinkDecision[];
}>;
