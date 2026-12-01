import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationDecisionConfidence,
  AnalysisDocumentationDecisionSignal,
} from "../../../types/analysis-documentation/analysis-documentation.types";
import {
  MIN_EVIDENCE_SEGMENTS_FOR_DOCUMENTATION,
  MIN_SOURCE_TEXT_CHARS_FOR_DOCUMENTATION,
} from "../catalog/analysis-documentation-decision-catalog.constants";
import { AnalysisDocumentationDecisionMetricsBase } from "../metrics/analysis-documentation-decision-metrics.base";
import type { DocumentationDecisionMetrics } from "../metrics/contracts/analysis-documentation-decision-metrics.types";

export abstract class AnalysisDocumentationDecisionSignalsBase extends AnalysisDocumentationDecisionMetricsBase {
  protected buildSignals(
    metrics: DocumentationDecisionMetrics,
  ): readonly AnalysisDocumentationDecisionSignal[] {
    return [
      ...this.signal(
        metrics.domainKeywordMatches > 0,
        "domain_terms",
        "Найдены доменные/продуктовые термины",
        Math.min(4, metrics.domainKeywordMatches),
        { matches: metrics.domainKeywordMatches },
      ),
      ...this.signal(
        metrics.testabilityKeywordMatches > 0,
        "testability_terms",
        "Найдены тестируемые правила или acceptance-сигналы",
        Math.min(3, metrics.testabilityKeywordMatches),
        { matches: metrics.testabilityKeywordMatches },
      ),
      ...this.signal(
        metrics.testCasesCount > 0,
        "generated_test_cases",
        "По scope сгенерированы тест-кейсы",
        Math.min(4, metrics.testCasesCount),
        {
          total: metrics.testCasesCount,
          positive: metrics.positiveTestCasesCount,
          negativeOrBoundary: metrics.negativeOrBoundaryTestCasesCount,
        },
      ),
      ...this.signal(
        metrics.reviewFindingsCount > 0,
        "requirements_review_findings",
        "Review выделил требования, пробелы, зависимости или риски",
        Math.min(3, metrics.reviewFindingsCount),
        {
          findings: metrics.reviewFindingsCount,
          questions: metrics.reviewQuestionsCount,
        },
      ),
      ...this.signal(
        metrics.documentationBindingsCount > 0,
        "external_documentation_context",
        "К scope привязаны Wiki/PDF/XLS/DOC источники",
        Math.min(2, metrics.documentationBindingsCount),
        { documents: metrics.documentationBindingsCount },
      ),
      ...this.signal(
        metrics.imageAttachmentsCount > 0,
        "image_attachments_present",
        "В scope есть изображения или скриншоты без текстового extraction",
        0,
        { imageAttachments: metrics.imageAttachmentsCount },
      ),
      ...this.signal(
        metrics.childTasksCount > 0,
        "epic_or_child_scope",
        "Scope содержит дочерние или связанные задачи",
        Math.min(2, metrics.childTasksCount),
        {
          trackerTasks: metrics.trackerTasksCount,
          childTasks: metrics.childTasksCount,
        },
      ),
      ...this.signal(
        metrics.commentsCount > 0,
        "stakeholder_discussion",
        "В задачах есть комментарии с контекстом обсуждения",
        1,
        { comments: metrics.commentsCount },
      ),
      ...this.signal(
        metrics.evidenceSegmentsCount < MIN_EVIDENCE_SEGMENTS_FOR_DOCUMENTATION,
        "insufficient_evidence_segments",
        "Недостаточно evidence-сегментов",
        -4,
        { evidenceSegments: metrics.evidenceSegmentsCount },
      ),
      ...this.signal(
        metrics.sourceTextChars < MIN_SOURCE_TEXT_CHARS_FOR_DOCUMENTATION,
        "insufficient_source_text",
        "Недостаточно исходного текста",
        -3,
        { sourceTextChars: metrics.sourceTextChars },
      ),
      ...this.signal(
        metrics.explicitNonProductMatches > 0,
        "explicit_non_product_scope",
        "Источники явно говорят об отсутствии продуктовых изменений",
        -5,
        { matches: metrics.explicitNonProductMatches },
      ),
      ...this.signal(
        metrics.technicalOnlyKeywordMatches >= 3 && metrics.domainKeywordMatches === 0,
        "technical_scope_without_domain_terms",
        "Scope похож на техническую работу без доменных терминов",
        -4,
        { matches: metrics.technicalOnlyKeywordMatches },
      ),
    ];
  }

  protected buildDecision(input: Readonly<{
    status: AnalysisDocumentationDecision["status"];
    confidence: AnalysisDocumentationDecisionConfidence;
    reasonCode: string;
    safeMessage: string;
    signals: readonly AnalysisDocumentationDecisionSignal[];
  }>): AnalysisDocumentationDecision {
    return {
      status: input.status,
      shouldCreateWikiPage: input.status === "product_documentation",
      confidence: input.confidence,
      reasonCode: input.reasonCode,
      safeMessage: input.safeMessage,
      signals: input.signals,
    };
  }

  protected signal(
    enabled: boolean,
    code: string,
    label: string,
    score: number,
    details: Readonly<Record<string, string | number | boolean>>,
  ): readonly AnalysisDocumentationDecisionSignal[] {
    return enabled ? [{ code, label, score, details }] : [];
  }

  protected sumScores(
    signals: readonly AnalysisDocumentationDecisionSignal[],
    direction: "positive" | "negative",
  ): number {
    return signals.reduce((total, signal) => {
      if (direction === "positive" && signal.score > 0) {
        return total + signal.score;
      }
      if (direction === "negative" && signal.score < 0) {
        return total + Math.abs(signal.score);
      }
      return total;
    }, 0);
  }


}
