import type { DocumentationBindingAcquisitionProgress } from "../documentation-binding/documentation-binding.types";

export type DocumentationBindingProgressHandler = (
  event: DocumentationBindingAcquisitionProgress,
) => Promise<void> | void;
