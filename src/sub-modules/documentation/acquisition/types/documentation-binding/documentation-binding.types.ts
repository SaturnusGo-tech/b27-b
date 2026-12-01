// src/sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types.ts

import type {
  DocumentationSource,
  DocumentationSourceKind,
} from "../documentation/documentation.types";
import type { DocumentationLinkOrigin } from "../documentation-link/documentation-link.types";

export type NormalizedDocumentationBinding = Readonly<{
  sourceId: string;
  documentationUrl: string;
  displayName?: string;
  sourceKind: DocumentationSourceKind;
  trackerKey: string;
  trackerSourceId: string;
  trackerReference: string;
  sourceRole?: "primary" | "follow_up";
  discoveredFromSourceId?: string;
  discoveryOrigin?: DocumentationLinkOrigin;
  discoveryReason?: string;
}>;

export type BoundDocumentationSource = Readonly<{
  trackerKey: string;
  trackerSourceId: string;
  trackerReference: string;
  displayName?: string;
  sourceKind: DocumentationSourceKind;
  documentation: DocumentationSource;
  sourceRole?: "primary" | "follow_up";
  discoveredFromSourceId?: string;
  discoveryOrigin?: DocumentationLinkOrigin;
  discoveryReason?: string;
}>;

export type DocumentationBindingAcquisitionWarning = Readonly<{
  code: string;
  message: string;
  sourceId: string;
  retryable: boolean;
  category: string | null;
  httpStatus: number | null;
  metadata?: Readonly<Record<string, string | number | boolean | null>>;
}>;

export type DocumentationBindingAcquisitionResult = Readonly<{
  collected: readonly BoundDocumentationSource[];
  warnings: readonly DocumentationBindingAcquisitionWarning[];
}>;

export type DocumentationBindingAcquisitionProgress =
  | Readonly<{
      type: "documentation_reading";
      sourceId: string;
      trackerKey: string;
      sourceKind: DocumentationSourceKind;
      documentationUrl: string;
    }>
  | Readonly<{
      type: "documentation_collected";
      sourceId: string;
      trackerKey: string;
      sourceKind: DocumentationSourceKind;
      contentFamily: DocumentationSource["contentFamily"];
      readerToolName: string;
      textChars: number;
      truncated: boolean;
    }>
  | Readonly<{
      type: "documentation_failed";
      sourceId: string;
      trackerKey: string;
      sourceKind: DocumentationSourceKind;
      code: string;
      message: string;
      retryable: boolean;
      category: string | null;
      httpStatus: number | null;
      metadata?: Readonly<Record<string, string | number | boolean | null>>;
    }>
  | Readonly<{
      type: "documentation_link_selected";
      sourceId: string;
      trackerKey: string;
      sourceKind: DocumentationSourceKind;
      documentationUrl: string;
      parentSourceId: string;
      origin: DocumentationLinkOrigin;
      reason: string;
      score: number;
      threshold: number;
    }>
  | Readonly<{
      type: "documentation_link_skipped";
      trackerKey: string;
      sourceKind: DocumentationSourceKind;
      documentationUrl: string;
      parentSourceId: string;
      origin: DocumentationLinkOrigin;
      reason: string;
      score: number;
      threshold: number;
    }>;
