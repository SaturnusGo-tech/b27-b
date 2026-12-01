import { Injectable } from "@nestjs/common";

import { AiModelSelectionService } from "../../../analysis/services/ai-model-selection/ai-model-selection.service";
import { AnalysisTemplateApplicabilityEvaluatorService } from "../../../templates/services/analysis-template-applicability-evaluator/analysis-template-applicability-evaluator.service";
import type {
  AnalysisDocumentationBindingInput,
  AnalysisTrackerReferenceInput,
  CreateAnalysisSessionInput,
} from "../../types/analysis-session/analysis-session.types";
import type { CreateAnalysisSessionDto } from "../../dto/create-analysis-session/create-analysis-session.dto";
import { AnalysisModeNormalizerService } from "../analysis-mode-normalizer/analysis-mode-normalizer.service";
import type { AnalysisWikiDocumentationRequest } from "../../../documentation/types/analysis-documentation/analysis-documentation.types";

@Injectable()
export class AnalysisSessionRequestFactoryService {
  public constructor(
    private readonly modes: AnalysisModeNormalizerService,
    private readonly modelSelection: AiModelSelectionService,
    private readonly templateApplicability: AnalysisTemplateApplicabilityEvaluatorService,
  ) {}

  create(dto: CreateAnalysisSessionDto): CreateAnalysisSessionInput {
    const mode = this.modes.normalize({
      mode: dto.mode,
      modeToggles: dto.modeToggles,
    });
    const trackerReferences = this.toTrackerReferences(dto);
    const documentationBindings = this.toDocumentationBindings(dto);
    const evaluation = this.templateApplicability.evaluateCreateRequest({
      trackerReferences,
      documentationBindings,
      mode,
      ...(dto.templateCode ? { templateCode: dto.templateCode } : {}),
    });

    this.templateApplicability.assertCreateAllowed(evaluation.assessment);

    return {
      displayName: this.optionalString(dto.displayName),
      trackerReferences,
      documentationBindings,
      mode,
      modelSelection: this.modelSelection.normalize(dto.modelSelection),
      language: dto.language ?? "ru",
      template: evaluation.selection,
      populateTrackerTask: dto.populateTrackerTask ?? false,
      publishTestCasesToTms: dto.publishTestCasesToTms ?? false,
      wikiDocumentation: this.toWikiDocumentation(dto),
      idempotencyKey: dto.idempotencyKey?.trim() || null,
    };
  }

  private toTrackerReferences(
    dto: CreateAnalysisSessionDto,
  ): readonly AnalysisTrackerReferenceInput[] {
    return dto.trackerReferences.map((item) => ({
      reference: item.reference.trim(),
      includeChildTasks: item.includeChildTasks,
    }));
  }

  private toDocumentationBindings(
    dto: CreateAnalysisSessionDto,
  ): readonly AnalysisDocumentationBindingInput[] {
    return (dto.documentationBindings ?? []).map((item) => ({
      documentationUrl: item.documentationUrl.trim(),
      trackerReference: item.trackerReference.trim(),
    }));
  }

  private toWikiDocumentation(
    dto: CreateAnalysisSessionDto,
  ): AnalysisWikiDocumentationRequest {
    const request = dto.wikiDocumentation;

    return {
      writeConsent: request?.writeConsent === true,
      mode: request?.mode ?? "draft_only",
      targetRootSlug: this.optionalString(request?.targetRootSlug),
      parentPageSlug: this.optionalString(request?.parentPageSlug),
      pageSlug: this.optionalString(request?.pageSlug),
      title: this.optionalString(request?.title),
    };
  }

  private optionalString(value: string | undefined): string | null {
    const normalized = value?.trim();
    return normalized ? normalized : null;
  }
}
