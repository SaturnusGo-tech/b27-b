import { Injectable } from "@nestjs/common";

import { AiOutputError } from "../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import { classifySourceEvidenceRole } from "../../../context/services/source-evidence-role-classifier/source-evidence-role-classifier";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type {
  RequirementsEvidenceClaim,
  RequirementsEvidenceReference,
  RequirementsEvidenceReferenceIndex,
} from "../../types/requirements-evidence/requirements-evidence.types";
import { RequirementsEvidenceLinkBuilderService } from "../requirements-evidence-link-builder/requirements-evidence-link-builder.service";

@Injectable()
export class RequirementsEvidenceResolverService {
  public constructor(
    private readonly links: RequirementsEvidenceLinkBuilderService,
  ) {}

  createReferenceIndex(
    context: SourceContext,
  ): RequirementsEvidenceReferenceIndex {
    const references = new Map<string, RequirementsEvidenceReference>();

    for (const segment of context.evidenceSegments) {
      if (references.has(segment.evidenceId)) {
        continue;
      }

      references.set(segment.evidenceId, {
        evidenceId: segment.evidenceId,
        sourceId: segment.sourceId,
        sourceKind: segment.sourceKind,
        evidenceKind: segment.evidenceKind,
        evidenceRole: classifySourceEvidenceRole(segment),
        label: segment.label,
        quote: segment.quote,
        href: segment.href,
        deepLinkUrl: this.links.createTextFragmentUrl(
          segment.href,
          segment.quote,
        ),
      });
    }

    return references;
  }

  resolve(
    claims: readonly RequirementsEvidenceClaim[],
    references: RequirementsEvidenceReferenceIndex,
  ): readonly RequirementsEvidenceReference[] {
    const resolved = new Map<string, RequirementsEvidenceReference>();

    for (const claim of claims) {
      const reference = references.get(claim.evidenceId);

      if (!reference) {
        throw new AiOutputError(
          "AI_OUTPUT_UNKNOWN_EVIDENCE",
          "AI provider referenced an unknown evidence identifier",
        );
      }

      resolved.set(reference.evidenceId, reference);
    }

    return [...resolved.values()];
  }
}
