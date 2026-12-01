import { Injectable } from "@nestjs/common";

import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { RequirementsFinding, RequirementsQuestion, RequirementsReviewArtifact, RequirementsReviewFindingSection } from "../../../types/requirements-review/requirements-review.types";
import type { ReviewAnalyticsFocusItem } from "../../../types/review-analytics-focus/review-analytics-focus.types";
import type { TestCasesTmsKnowledgeExample, TestCasesTmsKnowledgeProfile } from "../../../types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";
import type {
  TestCasePriority,
  TestCaseType,
  TestCasesCoverageKind,
  TestCasesCoveragePlan,
  TestCasesCoveragePlanItem,
  TestCasesTmsMatchKind,
} from "../../../types/test-cases/test-cases.types";

type FindingWithSection = Readonly<{
  section: RequirementsReviewFindingSection;
  sectionIndex: number;
  item: RequirementsFinding;
}>;

const MAX_COVERAGE_ITEMS = 60;
const MAX_FOCUS_ITEMS = 30;
const MAX_FINDINGS = 45;
const MAX_QUESTIONS = 15;
const MAX_TMS_REFS = 4;

const SECTION_LABEL_RU: Record<RequirementsReviewFindingSection, string> = {
  risks: "Риск",
  ambiguities: "Неясность",
  contradictions: "Противоречие",
  gaps: "Пробел",
  dependencies: "Зависимость",
  nonTestableAreas: "Непроверяемая область",
  criticalChecks: "Критическая проверка",
};

const SECTION_LABEL_EN: Record<RequirementsReviewFindingSection, string> = {
  risks: "Risk",
  ambiguities: "Ambiguity",
  contradictions: "Contradiction",
  gaps: "Gap",
  dependencies: "Dependency",
  nonTestableAreas: "Non-testable area",
  criticalChecks: "Critical check",
};

@Injectable()
export class TestCasesCoveragePlanService {
  build(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    tmsKnowledge: TestCasesTmsKnowledgeProfile | null,
    language: "ru" | "en",
  ): TestCasesCoveragePlan {
    const findings = this.findings(review).slice(0, MAX_FINDINGS);
    const focusItems = this.focusItems(review).slice(0, MAX_FOCUS_ITEMS);
    const questions = (review?.questions ?? []).slice(0, MAX_QUESTIONS);
    const evidenceById = new Map(
      context.evidenceSegments.map((segment) => [segment.evidenceId, segment] as const),
    );
    const examples = tmsKnowledge?.examples ?? [];
    const coverageItems = this.uniqueById([
      ...focusItems.map((item, index) =>
        this.fromFocusItem(item, index, findings, questions, examples, language),
      ),
      ...findings.map((finding, index) =>
        this.fromFinding(finding, index, focusItems, examples, language),
      ),
      ...questions.map((question, index) =>
        this.fromQuestion(question, index, examples, language),
      ),
    ])
      .map((item) => this.withEvidenceSourceHints(item, evidenceById))
      .sort((left, right) => this.priorityScore(right.priority) - this.priorityScore(left.priority))
      .slice(0, MAX_COVERAGE_ITEMS);

    return {
      version: "test-cases-coverage-plan-v1",
      language,
      purpose: language === "en"
        ? "Compact test coverage plan. Generate human QA cases from these items before using raw source text."
        : "Компактный план покрытия. Генерируй человеческие QA test cases из этих пунктов до использования raw source text.",
      qaWritingStandard: language === "en"
        ? "Human-runnable project test case: product/path title, standalone preconditions, one action per step, observable expected result, productGroup/product/regression custom fields."
        : "Человеческий проектный тест-кейс: title с продуктом/путём, самостоятельные предусловия, одно действие на шаг, наблюдаемый expectedResult, customFields productGroup/product/regression.",
      sourceMode: review ? "review_and_source" : "source_only",
      coverageItems,
    };
  }

  private fromFocusItem(
    focus: ReviewAnalyticsFocusItem,
    index: number,
    findings: readonly FindingWithSection[],
    questions: readonly RequirementsQuestion[],
    examples: readonly TestCasesTmsKnowledgeExample[],
    language: "ru" | "en",
  ): TestCasesCoveragePlanItem {
    const sourceIds = this.unique(focus.evidence.map((item) => item.sourceId).filter(Boolean));
    const relatedFindings = this.relatedFindings(sourceIds, focus, findings).slice(0, 4);
    const relatedQuestions = this.relatedQuestions(sourceIds, questions).slice(0, 3);
    const evidenceIds = this.unique(relatedFindings.flatMap((item) => item.item.evidenceRefs.map((ref) => ref.evidenceId)));
    const reviewRefs = this.unique(relatedFindings.map((item) => this.findingId(item)));
    const questionRefs = this.unique(relatedQuestions.map((item, questionIndex) => this.questionId(item, questionIndex)));
    const tmsRefs = this.matchTmsExamples(focus.title, focus.summary, examples);
    const kind = this.kindFromFocus(focus);

    return {
      id: `qa-focus-${this.safeId(focus.id) || index + 1}`,
      kind,
      priority: this.normalizePriority(focus.priority),
      recommendedTestType: this.testTypeFromKind(kind),
      titleHint: this.compact(focus.title, 180),
      humanScenario: this.compact(focus.summary || focus.qaFocus, 600),
      actorHint: null,
      entryPointHint: this.entryPointHint(`${focus.title}\n${focus.summary}\n${focus.qaFocus}`),
      coverageReason: this.compact(focus.qaFocus || focus.businessImpact || focus.preventedFailure, 700),
      sourceIds,
      evidenceIds,
      reviewRefs,
      qaFocusRefs: [focus.id],
      questionRefs,
      tmsKnowledgeExampleIds: tmsRefs.map((item) => item.exampleId),
      tmsMatchKind: this.tmsMatchKind(tmsRefs, focus.title),
      preconditionHints: this.preconditionHints(tmsRefs),
      stepHints: this.stepHints(tmsRefs),
      expectedResultHints: this.expectedResultHints(tmsRefs),
      blockedByQuestion: null,
      productGroupHint: this.productGroupHint(`${focus.title}\n${focus.summary}`),
      productHint: this.productHint(`${focus.title}\n${focus.summary}`),
      regressionCandidate: focus.priority === "critical" || focus.priority === "high" || /регресс|regression|релиз|release/i.test(focus.riskZones.join(" ")),
    };
  }

  private fromFinding(
    finding: FindingWithSection,
    index: number,
    focusItems: readonly ReviewAnalyticsFocusItem[],
    examples: readonly TestCasesTmsKnowledgeExample[],
    language: "ru" | "en",
  ): TestCasesCoveragePlanItem {
    const item = finding.item;
    const sourceIds = item.sourceIds;
    const evidenceIds = item.evidenceRefs.map((ref) => ref.evidenceId);
    const relatedFocus = focusItems
      .filter((focus) => focus.evidence.some((ref) => sourceIds.includes(ref.sourceId)))
      .slice(0, 3);
    const tmsRefs = this.matchTmsExamples(item.title, `${item.description}\n${item.action}`, examples);
    const kind = this.kindFromFinding(finding.section, item);
    const sectionLabel = language === "en" ? SECTION_LABEL_EN[finding.section] : SECTION_LABEL_RU[finding.section];

    return {
      id: `review-${finding.section}-${this.safeId(item.id) || index + 1}`,
      kind,
      priority: item.severity,
      recommendedTestType: this.testTypeFromKind(kind),
      titleHint: this.compact(`${sectionLabel}. ${item.title}`, 180),
      humanScenario: this.compact(item.description || item.title, 700),
      actorHint: null,
      entryPointHint: this.entryPointHint(`${item.title}\n${item.description}\n${item.action}`),
      coverageReason: this.compact(item.action || item.impact, 700),
      sourceIds,
      evidenceIds,
      reviewRefs: [this.findingId(finding)],
      qaFocusRefs: relatedFocus.map((focus) => focus.id),
      questionRefs: [],
      tmsKnowledgeExampleIds: tmsRefs.map((example) => example.exampleId),
      tmsMatchKind: this.tmsMatchKind(tmsRefs, item.title),
      preconditionHints: this.preconditionHints(tmsRefs),
      stepHints: this.stepHints(tmsRefs),
      expectedResultHints: this.expectedResultHints(tmsRefs),
      blockedByQuestion: null,
      productGroupHint: this.productGroupHint(`${item.title}\n${item.description}`),
      productHint: this.productHint(`${item.title}\n${item.description}`),
      regressionCandidate: item.severity === "critical" || item.severity === "high" || finding.section === "criticalChecks" || finding.section === "risks",
    };
  }

  private fromQuestion(
    question: RequirementsQuestion,
    index: number,
    examples: readonly TestCasesTmsKnowledgeExample[],
    language: "ru" | "en",
  ): TestCasesCoveragePlanItem {
    const tmsRefs = this.matchTmsExamples(question.question, question.rationale, examples);
    const titlePrefix = language === "en" ? "Clarification" : "Уточнение";
    return {
      id: `question-${this.safeId(question.id) || index + 1}`,
      kind: "clarification_blocked",
      priority: "medium",
      recommendedTestType: "functional",
      titleHint: this.compact(`${titlePrefix}. ${question.question}`, 180),
      humanScenario: this.compact(question.rationale || question.question, 700),
      actorHint: null,
      entryPointHint: this.entryPointHint(`${question.question}\n${question.rationale}`),
      coverageReason: this.compact(question.rationale || question.question, 700),
      sourceIds: question.sourceIds,
      evidenceIds: question.evidenceRefs.map((ref) => ref.evidenceId),
      reviewRefs: [],
      qaFocusRefs: [],
      questionRefs: [this.questionId(question, index)],
      tmsKnowledgeExampleIds: tmsRefs.map((example) => example.exampleId),
      tmsMatchKind: this.tmsMatchKind(tmsRefs, question.question),
      preconditionHints: this.preconditionHints(tmsRefs),
      stepHints: this.stepHints(tmsRefs),
      expectedResultHints: this.expectedResultHints(tmsRefs),
      blockedByQuestion: question.question,
      productGroupHint: this.productGroupHint(`${question.question}\n${question.rationale}`),
      productHint: this.productHint(`${question.question}\n${question.rationale}`),
      regressionCandidate: false,
    };
  }

  private withEvidenceSourceHints(
    item: TestCasesCoveragePlanItem,
    evidenceById: ReadonlyMap<string, SourceContext["evidenceSegments"][number]>,
  ): TestCasesCoveragePlanItem {
    const evidenceSegments = item.evidenceIds
      .map((evidenceId) => evidenceById.get(evidenceId))
      .filter((segment): segment is SourceContext["evidenceSegments"][number] => Boolean(segment));
    if (evidenceSegments.length === 0) return item;

    const sourceIds = this.unique([
      ...item.sourceIds,
      ...evidenceSegments.map((segment) => segment.sourceId),
    ]).slice(0, 20);
    const preconditionHints = this.unique([
      ...item.preconditionHints,
      ...evidenceSegments
        .filter((segment) => /макет|figma|эпик|тестов|данн|роль|стенд|crm|hq|настрой|помещ|сч[её]т|аккаунт|feature|flag/i.test(segment.quote))
        .map((segment) => this.compact(segment.quote, 220)),
    ]).slice(0, 8);

    return {
      ...item,
      sourceIds,
      preconditionHints,
    };
  }

  private findings(review: RequirementsReviewArtifact | null): readonly FindingWithSection[] {
    if (!review) return [];
    const sections: readonly RequirementsReviewFindingSection[] = [
      "risks",
      "ambiguities",
      "contradictions",
      "gaps",
      "dependencies",
      "nonTestableAreas",
      "criticalChecks",
    ];
    return sections.flatMap((section) =>
      review[section].map((item, index) => ({ section, sectionIndex: index, item })),
    );
  }

  private focusItems(review: RequirementsReviewArtifact | null): readonly ReviewAnalyticsFocusItem[] {
    return review?.reviewAnalyticsFocus?.groups.flatMap((group) => group.items) ?? [];
  }

  private relatedFindings(
    sourceIds: readonly string[],
    focus: ReviewAnalyticsFocusItem,
    findings: readonly FindingWithSection[],
  ): readonly FindingWithSection[] {
    const sources = new Set(sourceIds);
    const focusText = this.normalizeText(`${focus.title}\n${focus.summary}\n${focus.qaFocus}`);
    return findings.filter((finding) =>
      finding.item.sourceIds.some((sourceId) => sources.has(sourceId)) ||
      this.overlapScore(focusText, this.normalizeText(`${finding.item.title}\n${finding.item.description}`)) >= 2,
    );
  }

  private relatedQuestions(
    sourceIds: readonly string[],
    questions: readonly RequirementsQuestion[],
  ): readonly RequirementsQuestion[] {
    const sources = new Set(sourceIds);
    return questions.filter((question) => question.sourceIds.some((sourceId) => sources.has(sourceId)));
  }

  private findingId(finding: FindingWithSection): string {
    return finding.item.id ?? `${finding.section}:${finding.sectionIndex + 1}`;
  }

  private questionId(question: RequirementsQuestion, index: number): string {
    return question.id ?? `question:${index + 1}`;
  }

  private kindFromFocus(focus: ReviewAnalyticsFocusItem): TestCasesCoverageKind {
    const text = this.normalizeText(`${focus.title}\n${focus.summary}\n${focus.qaFocus}\n${focus.riskZones.join(" ")}`);
    if (/интеграц|integration|crm|hq|api|endpoint|webhook|psp|эквайр/.test(text)) return "integration";
    if (/ошиб|негатив|отказ|таймаут|недоступ|negative|fail|error/.test(text)) return "negative";
    if (/границ|лимит|boundary|limit|edge/.test(text)) return "boundary";
    if (/регресс|release|релиз|regression/.test(text)) return "regression";
    return "happy_path";
  }

  private kindFromFinding(
    section: RequirementsReviewFindingSection,
    finding: RequirementsFinding,
  ): TestCasesCoverageKind {
    const text = this.normalizeText(`${finding.title}\n${finding.description}\n${finding.action}`);
    if (section === "dependencies" || /интеграц|integration|crm|hq|api|endpoint|webhook|psp|эквайр/.test(text)) return "integration";
    if (section === "risks" || /ошиб|негатив|отказ|таймаут|недоступ|negative|fail|error/.test(text)) return "negative";
    if (/границ|лимит|boundary|limit|edge/.test(text)) return "boundary";
    if (section === "criticalChecks") return "regression";
    return "happy_path";
  }

  private testTypeFromKind(kind: TestCasesCoverageKind): TestCaseType {
    if (kind === "negative") return "negative";
    if (kind === "boundary") return "boundary";
    if (kind === "integration") return "integration";
    if (kind === "regression") return "regression";
    return "functional";
  }

  private normalizePriority(value: string): TestCasePriority {
    if (value === "critical" || value === "high" || value === "medium" || value === "low") return value;
    return "medium";
  }

  private matchTmsExamples(
    title: string,
    body: string,
    examples: readonly TestCasesTmsKnowledgeExample[],
  ): readonly TestCasesTmsKnowledgeExample[] {
    if (examples.length === 0) return [];
    const needle = this.normalizeText(`${title}\n${body}`);
    return [...examples]
      .map((example) => ({
        example,
        score: example.score + this.overlapScore(needle, this.normalizeText(`${example.title}\n${example.description ?? ""}`)),
      }))
      .filter((item) => item.score > 0)
      .sort((left, right) => right.score - left.score)
      .slice(0, MAX_TMS_REFS)
      .map((item) => item.example);
  }

  private tmsMatchKind(
    examples: readonly TestCasesTmsKnowledgeExample[],
    title: string,
  ): TestCasesTmsMatchKind | null {
    if (examples.length === 0) return null;
    const titleText = this.normalizeText(title);
    const best = examples[0];
    if (!best) return null;
    const titleOverlap = this.overlapScore(titleText, this.normalizeText(best.title));
    if (best.score >= 12 || titleOverlap >= 4) return "duplicate_candidate";
    if (best.preconditions.length >= 3) return "same_domain_preconditions";
    if (best.steps.length >= 4) return "same_entrypoint_steps";
    if (/mobile|ios|android|crm|hq|admin|backoffice|мобил|прилож/i.test(best.sourceLabel)) return "same_product_style";
    return "weak_reference";
  }

  private preconditionHints(examples: readonly TestCasesTmsKnowledgeExample[]): readonly string[] {
    return this.unique(examples.flatMap((example) => example.preconditions)).slice(0, 8);
  }

  private stepHints(examples: readonly TestCasesTmsKnowledgeExample[]): readonly string[] {
    return this.unique(examples.flatMap((example) => example.steps.map((step) => step.action))).slice(0, 8);
  }

  private expectedResultHints(examples: readonly TestCasesTmsKnowledgeExample[]): readonly string[] {
    return this.unique(examples.flatMap((example) => example.steps.map((step) => step.expectedResult))).slice(0, 8);
  }

  private productGroupHint(text: string): string | null {
    const normalized = this.normalizeText(text);
    if (/жкх|лицев|помещ|дом|квартир|ук|сч[её]тчик|автоплат/.test(normalized)) return "ЖКХ";
    if (/страхован|полис/.test(normalized)) return "Страхование";
    if (/подписк|тариф|премиум|абонем/.test(normalized)) return "Подписки";
    if (/crm|hq|админ|оператор|агент/.test(normalized)) return "CRM/HQ";
    return null;
  }

  private productHint(text: string): string | null {
    const normalized = this.normalizeText(text);
    if (/автоплат/.test(normalized)) return "Автоплатёж";
    if (/сч[её]тчик|показан/.test(normalized)) return "Показания счётчиков";
    if (/страхован|полис/.test(normalized)) return "Страхование";
    if (/подписк|тариф/.test(normalized)) return "Подписки";
    if (/агент|чат|assistant/.test(normalized)) return "Агент";
    return null;
  }

  private entryPointHint(text: string): string | null {
    const normalized = this.normalizeText(text);
    if (/crm|hq|админ|оператор|backoffice/.test(normalized)) return "CRM/HQ";
    if (/мобил|прилож|ios|android|mobile/.test(normalized)) return "Мобильное приложение";
    if (/чат|агент|assistant/.test(normalized)) return "Чат/агент";
    if (/api|endpoint|webhook/.test(normalized)) return "API";
    if (/web|личн(?:ый|ом) кабинет|страниц/.test(normalized)) return "Web/личный кабинет";
    return null;
  }

  private priorityScore(value: TestCasePriority): number {
    if (value === "critical") return 4;
    if (value === "high") return 3;
    if (value === "medium") return 2;
    return 1;
  }

  private overlapScore(left: string, right: string): number {
    const leftTokens = new Set(left.split(/\s+/).filter((token) => token.length >= 4));
    if (leftTokens.size === 0) return 0;
    return right.split(/\s+/).filter((token) => leftTokens.has(token)).length;
  }

  private normalizeText(value: string): string {
    return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
  }

  private safeId(value: string | undefined): string {
    return (value ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9а-яё-]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80);
  }

  private compact(value: string, maxChars: number): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    return normalized.length <= maxChars
      ? normalized
      : `${normalized.slice(0, Math.max(maxChars - 3, 0)).trim()}...`;
  }

  private uniqueById(items: readonly TestCasesCoveragePlanItem[]): readonly TestCasesCoveragePlanItem[] {
    const seen = new Set<string>();
    const result: TestCasesCoveragePlanItem[] = [];
    for (const item of items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
    }
    return result;
  }

  private unique<T>(items: Iterable<T>): readonly T[] {
    return [...new Set(items)];
  }
}
