import type {
  BoundDocumentationSource,
  DocumentationBindingAcquisitionWarning,
} from "../../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import type { TrackerAcquisitionResult } from "../../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";

export type AssembleAnalysisContextInput = Readonly<{
  documentationBindings: readonly BoundDocumentationSource[];
  documentationWarnings: readonly DocumentationBindingAcquisitionWarning[];
  tracker: TrackerAcquisitionResult;
}>;
