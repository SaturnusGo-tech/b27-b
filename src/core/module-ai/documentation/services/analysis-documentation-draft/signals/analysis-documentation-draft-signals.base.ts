import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../../../analysis/types/requirements-review/requirements-review.types";
import type {
  GeneratedTestCase,
  TestCasesArtifact,
} from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../../sessions/types/analysis-scope/analysis-scope.types";
import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationDecisionSignal,
  AnalysisDocumentationSourceReference,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import {
  MAX_LONG_TEXT_CHARS,
  MAX_REFERENCE_SUMMARY_CHARS,
  MAX_SECTION_ITEMS,
} from "../rendering/analysis-documentation-draft-rendering.constants";
import { AnalysisDocumentationDraftSourcesBase } from "../sources/analysis-documentation-draft-sources.base";

export abstract class AnalysisDocumentationDraftSignalsBase extends AnalysisDocumentationDraftSourcesBase {
  protected renderDecisionSignals(
    signals: readonly AnalysisDocumentationDecisionSignal[],
  ): readonly string[] {
    if (signals.length === 0) {
      return ["- Агент не нашёл достаточных сигналов для продуктовой документации."];
    }

    return signals.map((signal) => {
      const score = signal.score > 0 ? `+${signal.score}` : `${signal.score}`;
      const details = this.renderSignalDetails(signal.details);
      return `- ${signal.label}: score ${score}${details ? ` (${details})` : ""}.`;
    });
  }

  protected renderDecisionSignalsEn(
    signals: readonly AnalysisDocumentationDecisionSignal[],
  ): readonly string[] {
    if (signals.length === 0) {
      return ["- Sova did not find enough signals for product documentation."];
    }

    return signals.map((signal) => {
      const score = signal.score > 0 ? `+${signal.score}` : `${signal.score}`;
      const details = this.renderSignalDetails(signal.details);
      return `- ${signal.label}: score ${score}${details ? ` (${details})` : ""}.`;
    });
  }

  protected renderSignalDetails(
    details: Readonly<Record<string, string | number | boolean>>,
  ): string {
    return Object.entries(details)
      .map(([key, value]) => `${key}=${value}`)
      .join(", ");
  }

}
