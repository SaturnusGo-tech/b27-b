import { Injectable } from "@nestjs/common";

import type { RequirementsReviewArtifact } from "../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { AnalysisDocumentationDecision } from "../../types/analysis-documentation/analysis-documentation.types";
import {
  MIN_EVIDENCE_SEGMENTS_FOR_DOCUMENTATION,
  MIN_SOURCE_TEXT_CHARS_FOR_DOCUMENTATION,
} from "./catalog/analysis-documentation-decision-catalog.constants";
import { AnalysisDocumentationDecisionSignalsBase } from "./signals/analysis-documentation-decision-signals.base";

export class AnalysisDocumentationDecisionService extends AnalysisDocumentationDecisionSignalsBase {
  decide(input: Readonly<{
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
  }>): AnalysisDocumentationDecision {
    const metrics = this.calculateMetrics(input);
    const signals = this.buildSignals(metrics);
    const positiveScore = this.sumScores(signals, "positive");
    const negativeScore = this.sumScores(signals, "negative");

    if (
      (metrics.evidenceSegmentsCount === 0 || metrics.sourceTextChars === 0) &&
      metrics.imageAttachmentsCount > 0
    ) {
      return this.buildDecision({
        status: "needs_human_review",
        confidence: "medium",
        reasonCode: "DOCUMENTATION_IMAGE_ONLY_CONTEXT",
        safeMessage:
          "Wiki-документация требует ручной проверки: в scope есть изображения/скриншоты, но нет достаточного текстового evidence для автодокументации.",
        signals,
      });
    }

    if (metrics.evidenceSegmentsCount === 0 || metrics.sourceTextChars === 0) {
      return this.buildDecision({
        status: "not_applicable",
        confidence: "high",
        reasonCode: "DOCUMENTATION_NO_GROUNDED_EVIDENCE",
        safeMessage:
          "Wiki-документация не создавалась: в scope нет grounded evidence для продуктового описания.",
        signals,
      });
    }

    if (
      metrics.evidenceSegmentsCount < MIN_EVIDENCE_SEGMENTS_FOR_DOCUMENTATION ||
      metrics.sourceTextChars < MIN_SOURCE_TEXT_CHARS_FOR_DOCUMENTATION
    ) {
      return this.buildDecision({
        status: "needs_human_review",
        confidence: "medium",
        reasonCode: "DOCUMENTATION_CONTEXT_TOO_SMALL",
        safeMessage:
          "Wiki-документация требует ручной проверки: контекст слишком мал для безопасного продуктового документа.",
        signals,
      });
    }

    if (metrics.explicitNonProductMatches > 0 && metrics.testCasesCount === 0) {
      return this.buildDecision({
        status: "not_applicable",
        confidence: "high",
        reasonCode: "DOCUMENTATION_EXPLICITLY_NON_PRODUCT_SCOPE",
        safeMessage:
          "Wiki-документация не создавалась: источники явно указывают, что scope не меняет продуктовую или пользовательскую логику.",
        signals,
      });
    }

    if (positiveScore >= 7 && metrics.domainKeywordMatches > 0) {
      return this.buildDecision({
        status: "product_documentation",
        confidence: positiveScore - negativeScore >= 5 ? "high" : "medium",
        reasonCode: "DOCUMENTATION_PRODUCT_SCOPE_DETECTED",
        safeMessage:
          "Wiki-документация применима: scope содержит доменную логику, бизнес-правила или тестируемые пользовательские сценарии.",
        signals,
      });
    }

    if (positiveScore >= 5 && metrics.testCasesCount > 0) {
      return this.buildDecision({
        status: "product_documentation",
        confidence: "medium",
        reasonCode: "DOCUMENTATION_TESTABLE_SCOPE_DETECTED",
        safeMessage:
          "Wiki-документация применима: по scope выделены проверяемые сценарии и acceptance-контекст.",
        signals,
      });
    }

    if (
      metrics.technicalOnlyKeywordMatches >= 3 &&
      metrics.domainKeywordMatches === 0 &&
      metrics.testCasesCount === 0
    ) {
      return this.buildDecision({
        status: "not_applicable",
        confidence: "high",
        reasonCode: "DOCUMENTATION_TECHNICAL_SCOPE_ONLY",
        safeMessage:
          "Wiki-документация не создавалась: scope похож на техническую/инфраструктурную работу без продуктовой логики.",
        signals,
      });
    }

    if (positiveScore >= 3) {
      return this.buildDecision({
        status: "needs_human_review",
        confidence: "low",
        reasonCode: "DOCUMENTATION_AMBIGUOUS_PRODUCT_SCOPE",
        safeMessage:
          "Wiki-документация требует ручной проверки: продуктовые сигналы есть, но их недостаточно для автопубликации.",
        signals,
      });
    }

    if (metrics.imageAttachmentsCount > 0) {
      return this.buildDecision({
        status: "needs_human_review",
        confidence: "low",
        reasonCode: "DOCUMENTATION_IMAGE_CONTEXT_NOT_EXTRACTED",
        safeMessage:
          "Wiki-документация требует ручной проверки: scope содержит изображения/скриншоты, которые не были превращены в текстовое evidence.",
        signals,
      });
    }

    return this.buildDecision({
      status: "not_applicable",
      confidence: negativeScore >= 3 ? "high" : "medium",
      reasonCode: "DOCUMENTATION_NO_PRODUCT_REQUIREMENTS",
      safeMessage:
        "Wiki-документация не создавалась: scope не содержит достаточно бизнес-правил, доменной логики или тестируемых требований.",
      signals,
    });
  }


}
