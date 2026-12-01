import { Injectable } from "@nestjs/common";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type { AnalysisDocumentationBindingInput } from "../../../../../core/module-ai/sessions/types/analysis-session/analysis-session.types";
import type { NormalizedTrackerReference } from "../../../../sources/references/types/tracker-reference/tracker-reference.types";
import { TrackerReferenceNormalizerService } from "../../../../sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service";
import type { NormalizedDocumentationBinding } from "../../types/documentation-binding/documentation-binding.types";
import { DocumentationSourceClassifierService } from "../documentation-source-classifier/documentation-source-classifier.service";

@Injectable()
export class DocumentationBindingNormalizerService {
  public constructor(
    private readonly trackerReferences: TrackerReferenceNormalizerService,
    private readonly sourceClassifier: DocumentationSourceClassifierService,
  ) {}

  normalizeAll(
    bindings: readonly AnalysisDocumentationBindingInput[],
    roots: readonly NormalizedTrackerReference[],
  ): readonly NormalizedDocumentationBinding[] {
    if (bindings.length === 0) {
      return [];
    }

    const rootsByCanonicalId = new Map(
      roots.map((root) => [root.canonicalId, root] as const),
    );
    const deduped = new Map<string, NormalizedDocumentationBinding>();

    for (const binding of bindings) {
      const documentationUrl = binding.documentationUrl.trim();
      const trackerReference = binding.trackerReference.trim();

      if (!documentationUrl || !trackerReference) {
        throw new DomainValidationError(
          "DOCUMENTATION_BINDING_INVALID",
          "Documentation binding must contain both a URL and a Tracker reference",
        );
      }

      const normalizedTarget = this.trackerReferences.normalize({
        reference: trackerReference,
        includeChildTasks: false,
      });
      const root = rootsByCanonicalId.get(normalizedTarget.canonicalId);

      if (!root) {
        throw new DomainValidationError(
          "DOCUMENTATION_BINDING_TRACKER_REFERENCE_UNKNOWN",
          "Documentation can be linked only to Tracker tasks explicitly added to the analysis request",
          { trackerReference },
        );
      }

      const dedupeKey = `${root.canonicalId}|${documentationUrl}`;
      if (deduped.has(dedupeKey)) {
        continue;
      }

      const sourceId = `doc:${root.key}:${deduped.size + 1}`;
      deduped.set(dedupeKey, {
        sourceId,
        documentationUrl,
        sourceKind: this.sourceClassifier.classify(documentationUrl),
        trackerKey: root.key,
        trackerSourceId: root.canonicalId,
        trackerReference: root.input,
      });
    }

    return [...deduped.values()];
  }
}
