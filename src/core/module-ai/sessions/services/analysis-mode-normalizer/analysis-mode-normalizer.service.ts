import { Injectable } from "@nestjs/common";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { AnalysisMode } from "../../types/analysis-mode/analysis-mode";
import type { ModeTransportInput } from "../../types/analysis-mode-normalization/analysis-mode-normalization.types";

@Injectable()
export class AnalysisModeNormalizerService {
  normalize(input: ModeTransportInput): AnalysisMode {
    if (input.mode && input.modeToggles) {
      throw new DomainValidationError(
        "ANALYSIS_MODE_AMBIGUOUS",
        "Use either mode or modeToggles, not both",
      );
    }

    if (input.mode) return input.mode;
    if (!input.modeToggles) {
      throw new DomainValidationError("ANALYSIS_MODE_REQUIRED", "Analysis mode is required");
    }

    const selected = [
      input.modeToggles.requirementsReview ? AnalysisMode.RequirementsReview : null,
      input.modeToggles.requirementsReviewAndTestCases
        ? AnalysisMode.RequirementsReviewAndTestCases
        : null,
      input.modeToggles.testCasesOnly ? AnalysisMode.TestCasesOnly : null,
    ].filter((value): value is AnalysisMode => value !== null);

    if (selected.length !== 1) {
      throw new DomainValidationError(
        "ANALYSIS_MODE_TOGGLES_INVALID",
        "Exactly one mode toggle must be enabled",
      );
    }

    const mode = selected[0];
    if (!mode) {
      throw new DomainValidationError(
        "ANALYSIS_MODE_TOGGLES_INVALID",
        "Exactly one mode toggle must be enabled",
      );
    }
    return mode;
  }
}
