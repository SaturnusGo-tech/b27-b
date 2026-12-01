import { Injectable } from "@nestjs/common";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { DocumentationBindingNormalizerService } from "../../../../../sub-modules/documentation/acquisition/services/documentation-binding-normalizer/documentation-binding-normalizer.service";
import { TrackerReferenceNormalizerService } from "../../../../../sub-modules/sources/references/services/tracker-reference-normalizer/tracker-reference-normalizer.service";
import type {
  AnalysisTemplateApplicabilityAssessment,
  AnalysisTemplateApplicabilityEvaluation,
} from "../../types/analysis-template-applicability/analysis-template-applicability.types";
import type { AnalysisTemplateApplicabilityRequest } from "../../types/analysis-template-applicability-request/analysis-template-applicability-request.types";
import { AnalysisTemplateApplicabilityService } from "../analysis-template-applicability/analysis-template-applicability.service";
import { AnalysisTemplateResolverService } from "../analysis-template-resolver/analysis-template-resolver.service";

@Injectable()
export class AnalysisTemplateApplicabilityEvaluatorService {
  public constructor(
    private readonly templates: AnalysisTemplateResolverService,
    private readonly trackerReferences: TrackerReferenceNormalizerService,
    private readonly documentationBindings: DocumentationBindingNormalizerService,
    private readonly applicability: AnalysisTemplateApplicabilityService,
  ) {}

  evaluateCreateRequest(
    request: AnalysisTemplateApplicabilityRequest,
  ): AnalysisTemplateApplicabilityEvaluation {
    const selection = this.templates.resolveForCreate(
      request.templateCode,
      request.mode,
    );
    const template = this.templates.resolveStored(selection, request.mode);
    const roots = this.trackerReferences.normalizeAll(
      request.trackerReferences,
    );
    const bindings = this.documentationBindings.normalizeAll(
      request.documentationBindings,
      roots,
    );

    return {
      selection,
      assessment: this.applicability.assess(template, roots, bindings),
    };
  }

  assertCreateAllowed(
    assessment: AnalysisTemplateApplicabilityAssessment,
  ): void {
    if (assessment.status !== "blocked") {
      return;
    }

    const issue = assessment.blockingIssues[0];
    throw new DomainValidationError(
      issue?.code ?? "ANALYSIS_TEMPLATE_CONTEXT_INVALID",
      issue?.message ?? "Selected analysis template is not applicable to the requested context",
      { issueCount: assessment.blockingIssues.length },
    );
  }
}
