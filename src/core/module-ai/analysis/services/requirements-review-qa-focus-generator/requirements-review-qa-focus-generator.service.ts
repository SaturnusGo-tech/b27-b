import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { buildRequirementsReviewQaFocusPrompt } from "../../prompt/requirements-review-qa-focus/requirements-review-qa-focus.prompt";
import {
  requirementsReviewQaFocusJsonSchema,
  requirementsReviewQaFocusSchema,
} from "../../schema/requirements-review-qa-focus/requirements-review-qa-focus.schema";
import type { AiModelSelection } from "../../types/ai-model-selection/ai-model-selection.types";
import type { AiOutboundAnonymizationAuditRecord } from "../../types/ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { RequirementsEvidenceReference } from "../../types/requirements-evidence/requirements-evidence.types";
import type {
  RequirementsFinding,
  RequirementsReviewArtifact,
  RequirementsReviewFindingSection,
  ReviewSeverity,
} from "../../types/requirements-review/requirements-review.types";
import type {
  RequirementsReviewQaClarificationBlockerItem,
  RequirementsReviewQaFocusInput,
  RequirementsReviewQaFocusLlmOutput,
  RequirementsReviewQaFocusSourceItem,
  RequirementsReviewQaReleaseRiskFocusItem,
  RequirementsReviewQaStartHereItem,
  RequirementsReviewQaTestDesignFocusItem,
} from "../../types/requirements-review-qa-focus/requirements-review-qa-focus.types";
import type {
  ReviewAnalyticsFocus,
  ReviewAnalyticsFocusEvidence,
  ReviewAnalyticsFocusGroup,
  ReviewAnalyticsFocusItem,
  ReviewAnalyticsFocusPriority,
} from "../../types/review-analytics-focus/review-analytics-focus.types";
import { AiChatCompletionsClient } from "../ai-chat-completions/ai-chat-completions.client";
import { AiCompletionTargetResolverService } from "../ai-completion-target-resolver/ai-completion-target-resolver.service";

const FINDING_SECTIONS: readonly RequirementsReviewFindingSection[] = [
  "risks",
  "ambiguities",
  "contradictions",
  "gaps",
  "dependencies",
  "nonTestableAreas",
  "criticalChecks",
] as const;

const MAX_QA_FOCUS_FINDINGS = 180;
const MAX_QA_FOCUS_QUESTIONS = 80;
const MIN_QA_FOCUS_FINDINGS_WHEN_TRIMMING = 32;
const MIN_QA_FOCUS_QUESTIONS_WHEN_TRIMMING = 12;
const MAX_QA_FOCUS_EVIDENCE_PER_ITEM = 2;

const SEVERITY_WEIGHT: Record<ReviewSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const SECTION_WEIGHT: Record<RequirementsReviewFindingSection, number> = {
  risks: 7,
  contradictions: 6,
  gaps: 5,
  dependencies: 4,
  nonTestableAreas: 3,
  criticalChecks: 2,
  ambiguities: 1,
};

const PRIORITY_LABELS: Record<
  "ru" | "en",
  Record<ReviewAnalyticsFocusPriority, string>
> = {
  ru: {
    critical: "Критично",
    high: "Высокий",
    medium: "Средний",
    low: "Низкий",
  },
  en: {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
  },
};

const SECTION_LABELS: Record<
  RequirementsReviewFindingSection | "questions",
  Record<"ru" | "en", string>
> = {
  risks: { ru: "риски", en: "risks" },
  ambiguities: { ru: "неоднозначности", en: "ambiguities" },
  contradictions: { ru: "противоречия", en: "contradictions" },
  gaps: { ru: "пробелы", en: "gaps" },
  dependencies: { ru: "зависимости", en: "dependencies" },
  nonTestableAreas: { ru: "нетестируемость", en: "non-testable areas" },
  criticalChecks: { ru: "критичные проверки", en: "critical checks" },
  questions: { ru: "вопросы", en: "questions" },
};

const OWNER_HINT_LABELS: Record<
  RequirementsReviewQaClarificationBlockerItem["ownerHint"],
  Record<"ru" | "en", string>
> = {
  pm: { ru: "PM", en: "PM" },
  analyst: { ru: "аналитик", en: "analyst" },
  design: { ru: "дизайн", en: "design" },
  backend: { ru: "backend", en: "backend" },
  mobile: { ru: "mobile", en: "mobile" },
  qa: { ru: "QA", en: "QA" },
  unknown: { ru: "ответственный владелец", en: "the responsible owner" },
};

type FocusLanguage = "ru" | "en";

type SourceItemIndex = Readonly<{
  findings: ReadonlyMap<string, RequirementsReviewQaFocusSourceItem>;
  questions: ReadonlyMap<string, RequirementsReviewQaFocusSourceItem>;
  allItems: ReadonlyMap<string, RequirementsReviewQaFocusSourceItem>;
  evidence: ReadonlyMap<string, ReviewAnalyticsFocusEvidence>;
  evidenceByItemId: ReadonlyMap<string, ReadonlySet<string>>;
}>;

type ValidatedFocusLinks = Readonly<{
  linkedFindingIds: readonly string[];
  linkedQuestionIds: readonly string[];
  evidenceIds: readonly string[];
  linkedItems: readonly RequirementsReviewQaFocusSourceItem[];
}>;

type QaFocusGenerationResult = Readonly<{
  focus: ReviewAnalyticsFocus | null;
  outboundAudit: AiOutboundAnonymizationAuditRecord | null;
}>;

@Injectable()
export class RequirementsReviewQaFocusGeneratorService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly client: AiChatCompletionsClient,
    private readonly targetResolver: AiCompletionTargetResolverService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async generate(
    review: RequirementsReviewArtifact,
    language: FocusLanguage,
    modelSelection: AiModelSelection,
  ): Promise<QaFocusGenerationResult> {
    if (!this.isEnabled()) {
      return { focus: null, outboundAudit: null };
    }

    const input = this.buildInput(review, language);
    if (input.findings.length + input.questions.length === 0) {
      return { focus: null, outboundAudit: null };
    }

    const maxPromptChars = this.maxPromptChars();
    const fittedInput = this.fitInputToPromptBudget(input, maxPromptChars);
    const prompt = buildRequirementsReviewQaFocusPrompt(fittedInput);
    if (prompt.length > maxPromptChars) {
      this.logger.warn("Requirements review QA focus LLM skipped because compact prompt is oversized", {
        module: "core/module-ai/analysis",
        operation: "requirements_review_qa_focus_generation",
        promptChars: prompt.length,
        maxPromptChars,
        initialFindingsCount: input.findings.length,
        initialQuestionsCount: input.questions.length,
        fittedFindingsCount: fittedInput.findings.length,
        fittedQuestionsCount: fittedInput.questions.length,
      });
      return { focus: null, outboundAudit: null };
    }

    const target = this.targetResolver
      .resolveCandidates("requirements_review_qa_focus", modelSelection)
      .find((candidate) => candidate.canStructuredOutput);

    if (!target) {
      this.logger.warn("Requirements review QA focus LLM skipped because no structured model target is available", {
        module: "core/module-ai/analysis",
        operation: "requirements_review_qa_focus_generation",
      });
      return { focus: null, outboundAudit: null };
    }

    try {
      const raw = await this.client.createStructuredObjectWithTarget(
        {
          schemaName: "requirements_review_qa_focus",
          schema: requirementsReviewQaFocusJsonSchema,
          prompt,
          modelSelection,
          metadata: {
            streamKind: "top_issues",
            artifactStreamId: "requirements_review",
            workflowNodeId: "review-top-issues-llm",
          },
        },
        target,
      );
      const parsed = requirementsReviewQaFocusSchema.safeParse(raw.output);
      if (!parsed.success) {
        this.logger.warn("Requirements review QA focus LLM output rejected by schema", {
          module: "core/module-ai/analysis",
          operation: "requirements_review_qa_focus_validation",
          issues: parsed.error.issues.slice(0, 8).map((issue) => ({
            path: issue.path.join("."),
            code: issue.code,
            message: issue.message,
          })),
        });
        return { focus: null, outboundAudit: raw.outboundAudit ?? null };
      }

      const focus = this.toReviewAnalyticsFocus(
        parsed.data,
        this.buildIndex(fittedInput),
        language,
      );
      if (!focus) {
        this.logger.warn("Requirements review QA focus LLM produced no valid linked focus items", {
          module: "core/module-ai/analysis",
          operation: "requirements_review_qa_focus_validation",
        });
      }

      return { focus, outboundAudit: raw.outboundAudit ?? null };
    } catch (error) {
      this.logger.warn("Requirements review QA focus LLM failed; top issues will stay unavailable for this run", {
        module: "core/module-ai/analysis",
        operation: "requirements_review_qa_focus_generation",
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return { focus: null, outboundAudit: null };
    }
  }

  private isEnabled(): boolean {
    return this.config.requirementsReview.qaFocusLlmEnabled === true;
  }

  private maxPromptChars(): number {
    return Math.max(8_000, this.config.requirementsReview.qaFocusLlmMaxPromptChars);
  }

  private fitInputToPromptBudget(
    input: RequirementsReviewQaFocusInput,
    maxPromptChars: number,
  ): RequirementsReviewQaFocusInput {
    let findings = [...input.findings];
    let questions = [...input.questions];
    let fitted: RequirementsReviewQaFocusInput = {
      ...input,
      findings,
      questions,
    };

    while (
      buildRequirementsReviewQaFocusPrompt(fitted).length > maxPromptChars &&
      (findings.length > MIN_QA_FOCUS_FINDINGS_WHEN_TRIMMING ||
        questions.length > MIN_QA_FOCUS_QUESTIONS_WHEN_TRIMMING)
    ) {
      if (
        findings.length > MIN_QA_FOCUS_FINDINGS_WHEN_TRIMMING &&
        findings.length >= questions.length
      ) {
        findings = findings.slice(0, -8);
      } else if (questions.length > MIN_QA_FOCUS_QUESTIONS_WHEN_TRIMMING) {
        questions = questions.slice(0, -6);
      } else {
        findings = findings.slice(0, -8);
      }

      fitted = {
        ...input,
        findings,
        questions,
      };
    }

    if (
      fitted.findings.length !== input.findings.length ||
      fitted.questions.length !== input.questions.length
    ) {
      this.logger.info("Requirements review QA focus LLM compact input fitted to prompt budget", {
        module: "core/module-ai/analysis",
        operation: "requirements_review_qa_focus_prompt_fit",
        initialFindingsCount: input.findings.length,
        initialQuestionsCount: input.questions.length,
        fittedFindingsCount: fitted.findings.length,
        fittedQuestionsCount: fitted.questions.length,
        maxPromptChars,
        promptChars: buildRequirementsReviewQaFocusPrompt(fitted).length,
      });
    }

    return fitted;
  }

  private buildInput(
    review: RequirementsReviewArtifact,
    language: FocusLanguage,
  ): RequirementsReviewQaFocusInput {
    const findings = FINDING_SECTIONS.flatMap((section) =>
      review[section].map((finding, index) =>
        this.toFindingInput(section, finding, index),
      ),
    )
      .filter((item) => item.evidence.length > 0)
      .sort((left, right) => this.compareFindingInputs(left, right))
      .slice(0, MAX_QA_FOCUS_FINDINGS);
    const questions = review.questions
      .map((question, index) => ({
        id: question.id ?? `question:${index + 1}`,
        section: "questions" as const,
        severity: "medium" as const,
        title: this.truncateText(question.question, 240),
        description: this.truncateText(question.rationale, 420),
        evidence: this.toEvidenceInput(question.evidenceRefs),
      }))
      .filter((item) => item.evidence.length > 0)
      .slice(0, MAX_QA_FOCUS_QUESTIONS);

    return {
      language,
      reviewId: this.reviewId(review),
      findings,
      questions,
    };
  }

  private toFindingInput(
    section: RequirementsReviewFindingSection,
    finding: RequirementsFinding,
    index: number,
  ): RequirementsReviewQaFocusSourceItem {
    return {
      id: finding.id ?? `finding:${section}:${index + 1}`,
      section,
      severity: finding.severity,
      title: this.truncateText(finding.title, 220),
      description: this.truncateText(finding.description, 480),
      impact: this.truncateText(finding.impact, 320),
      action: this.truncateText(finding.action, 320),
      evidence: this.toEvidenceInput(finding.evidenceRefs),
    };
  }

  private toEvidenceInput(
    refs: readonly RequirementsEvidenceReference[],
  ): readonly RequirementsReviewQaFocusSourceItem["evidence"][number][] {
    return refs.slice(0, MAX_QA_FOCUS_EVIDENCE_PER_ITEM).map((ref) => ({
      evidenceId: ref.evidenceId,
      sourceId: ref.sourceId,
      label: this.truncateText(ref.label, 110),
      quote: this.truncateText(ref.quote, 180),
      url: ref.deepLinkUrl ?? ref.href ?? undefined,
    }));
  }

  private buildIndex(input: RequirementsReviewQaFocusInput): SourceItemIndex {
    const findings = new Map(input.findings.map((item) => [item.id, item] as const));
    const questions = new Map(input.questions.map((item) => [item.id, item] as const));
    const allItems = new Map<string, RequirementsReviewQaFocusSourceItem>([
      ...findings,
      ...questions,
    ]);
    const evidence = new Map<string, ReviewAnalyticsFocusEvidence>();
    const evidenceByItemId = new Map<string, ReadonlySet<string>>();

    for (const item of allItems.values()) {
      const ids = new Set<string>();
      for (const ref of item.evidence) {
        ids.add(ref.evidenceId);
        evidence.set(ref.evidenceId, {
          sourceId: ref.sourceId,
          label: ref.label,
          ...(ref.quote ? { quote: ref.quote } : {}),
          ...(ref.url ? { url: ref.url } : {}),
        });
      }
      evidenceByItemId.set(item.id, ids);
    }

    return { findings, questions, allItems, evidence, evidenceByItemId };
  }

  private toReviewAnalyticsFocus(
    output: RequirementsReviewQaFocusLlmOutput,
    index: SourceItemIndex,
    language: FocusLanguage,
  ): ReviewAnalyticsFocus | null {
    const groups = [
      this.qaStartGroup(output.qaStartHere, index, language),
      this.testDesignGroup(output.testDesignFocus, index, language),
      this.clarificationGroup(output.clarificationBlockers, index, language),
      this.releaseRiskGroup(output.releaseRiskFocus, index, language),
    ].filter((group): group is ReviewAnalyticsFocusGroup => Boolean(group));

    if (groups.length === 0) {
      return null;
    }

    return {
      title: language === "en" ? "LLM QA focus" : "QA focus от LLM",
      subtitle:
        language === "en"
          ? "Independent LLM judge: the highest-signal issues selected from the accepted full review."
          : "Независимый LLM-judge: главное, что стоит разобрать первым из полного принятого review.",
      fieldLabels: {
        summary: language === "en" ? "SOVA focus" : "Фокус Sova",
        nextAction: language === "en" ? "Next action" : "Следующий шаг",
        owner: language === "en" ? "Owner" : "Владелец",
        decisionQuestion: language === "en" ? "Decision question" : "Вопрос к решению",
        qaFocus: "QA focus",
        pmAnalystFocus: language === "en" ? "PM/analyst" : "PM/аналитик",
        businessImpact: language === "en" ? "Impact" : "Эффект",
        unlocks: language === "en" ? "Unlocks" : "Что разблокирует",
        sourceIssues: language === "en" ? "Linked review findings" : "Связанные findings review",
        preventedFailure: language === "en" ? "Prevents" : "Предотвращает",
        evidence: language === "en" ? "Evidence" : "Источники",
      },
      groups,
    };
  }

  private qaStartGroup(
    items: readonly RequirementsReviewQaStartHereItem[],
    index: SourceItemIndex,
    language: FocusLanguage,
  ): ReviewAnalyticsFocusGroup | null {
    const focusItems = items.flatMap((item) => {
      const links = this.validateLinks(item, index);
      return links ? [this.focusItem({
        groupCode: "qaStart",
        title: item.title,
        summary: item.whyFirst,
        qaFocus: item.concreteAction,
        pmAnalystFocus: this.pmFocusFromLinks(links, language),
        businessImpact: this.impactFromLinks(links, item.whyFirst),
        preventedFailure: this.preventedFailureFromLinks(links, language),
        links,
        index,
        language,
      })] : [];
    });

    return this.group(
      "review-focus-group:qaStart",
      language === "en" ? "Where QA should start" : "С чего QA должен начать",
      language === "en"
        ? "LLM-ranked first checks over accepted findings and questions."
        : "LLM-ранжированные первые проверки по принятым findings и вопросам.",
      focusItems,
    );
  }

  private testDesignGroup(
    items: readonly RequirementsReviewQaTestDesignFocusItem[],
    index: SourceItemIndex,
    language: FocusLanguage,
  ): ReviewAnalyticsFocusGroup | null {
    const focusItems = items.flatMap((item) => {
      const links = this.validateLinks(item, index);
      if (!links) return [];
      const scenarios = item.scenariosToCover.join("; ");
      return [this.focusItem({
        groupCode: "testDesign",
        title: item.area,
        summary: item.riskIfSkipped,
        qaFocus:
          language === "en"
            ? `Cover these scenarios first: ${scenarios}.`
            : `Сначала покрыть сценарии: ${scenarios}.`,
        pmAnalystFocus: this.pmFocusFromLinks(links, language),
        businessImpact: this.impactFromLinks(links, item.riskIfSkipped),
        preventedFailure: item.riskIfSkipped,
        links,
        index,
        language,
      })];
    });

    return this.group(
      "review-focus-group:testDesign",
      language === "en" ? "Test design focus" : "Фокус тест-дизайна",
      language === "en"
        ? "Coverage directions that should be turned into tests."
        : "Направления покрытия, которые нужно превратить в проверки.",
      focusItems,
    );
  }

  private clarificationGroup(
    items: readonly RequirementsReviewQaClarificationBlockerItem[],
    index: SourceItemIndex,
    language: FocusLanguage,
  ): ReviewAnalyticsFocusGroup | null {
    const focusItems = items.flatMap((item) => {
      const links = this.validateLinks(item, index);
      if (!links) return [];
      return [this.focusItem({
        groupCode: "pmAnalyst",
        title: item.question,
        summary: item.blockedTestingDecision,
        qaFocus:
          language === "en"
            ? `Do not finalize related checks until this decision is answered by ${this.ownerHintLabel(item.ownerHint, language)}.`
            : `Не финализировать связанные проверки, пока ${this.ownerHintLabel(item.ownerHint, language)} не закроет это решение.`,
        pmAnalystFocus: item.blockedTestingDecision,
        businessImpact: this.impactFromLinks(links, item.blockedTestingDecision),
        preventedFailure:
          language === "en"
            ? "Prevents assumption-based test design and false acceptance."
            : "Предотвращает тест-дизайн на предположениях и ложную приемку.",
        links,
        index,
        language,
      })];
    });

    return this.group(
      "review-focus-group:pmAnalyst",
      language === "en" ? "What PM/analyst must resolve" : "Что нужно снять с PM/аналитика",
      language === "en"
        ? "Questions that block a confident QA decision."
        : "Вопросы, которые блокируют уверенное QA-решение.",
      focusItems,
    );
  }

  private releaseRiskGroup(
    items: readonly RequirementsReviewQaReleaseRiskFocusItem[],
    index: SourceItemIndex,
    language: FocusLanguage,
  ): ReviewAnalyticsFocusGroup | null {
    const focusItems = items.flatMap((item) => {
      const links = this.validateLinks(item, index);
      if (!links) return [];
      return [this.focusItem({
        groupCode: "releaseConfirmation",
        title: item.risk,
        summary: item.releaseImpact,
        qaFocus: item.mitigationBeforeTesting,
        pmAnalystFocus: this.pmFocusFromLinks(links, language),
        businessImpact: item.releaseImpact,
        preventedFailure: item.releaseImpact,
        links,
        index,
        language,
      })];
    });

    return this.group(
      "review-focus-group:releaseConfirmation",
      language === "en" ? "What must not ship without confirmation" : "Что нельзя выпускать без подтверждения",
      language === "en"
        ? "Release-gating risks derived from accepted review evidence."
        : "Релизные риски, выведенные из принятых review items и evidence.",
      focusItems,
    );
  }

  private validateLinks(
    item: Readonly<{
      linkedFindingIds: readonly string[];
      linkedQuestionIds: readonly string[];
      evidenceIds: readonly string[];
    }>,
    index: SourceItemIndex,
  ): ValidatedFocusLinks | null {
    const linkedFindingIds = this.unique(item.linkedFindingIds).filter((id) =>
      index.findings.has(id),
    );
    const linkedQuestionIds = this.unique(item.linkedQuestionIds).filter((id) =>
      index.questions.has(id),
    );
    const linkedItemIds = [...linkedFindingIds, ...linkedQuestionIds];
    if (linkedItemIds.length === 0) {
      return null;
    }

    const allowedEvidenceIds = new Set<string>();
    const linkedItems: RequirementsReviewQaFocusSourceItem[] = [];
    for (const linkedId of linkedItemIds) {
      const linkedItem = index.allItems.get(linkedId);
      if (!linkedItem) continue;
      linkedItems.push(linkedItem);
      for (const evidenceId of index.evidenceByItemId.get(linkedId) ?? []) {
        allowedEvidenceIds.add(evidenceId);
      }
    }

    const evidenceIds = this.unique(item.evidenceIds).filter(
      (evidenceId) => allowedEvidenceIds.has(evidenceId) && index.evidence.has(evidenceId),
    );
    if (evidenceIds.length === 0) {
      return null;
    }

    return {
      linkedFindingIds,
      linkedQuestionIds,
      evidenceIds,
      linkedItems,
    };
  }

  private focusItem(input: Readonly<{
    groupCode: string;
    title: string;
    summary: string;
    qaFocus: string;
    pmAnalystFocus: string;
    businessImpact: string;
    preventedFailure: string;
    links: ValidatedFocusLinks;
    index: SourceItemIndex;
    language: FocusLanguage;
  }>): ReviewAnalyticsFocusItem {
    const priority = this.priorityFromLinks(input.links);
    const riskZones = this.riskZonesFromLinks(input.links, input.language);
    const decisionQuestion = this.decisionQuestionFromLinks(input.links);
    const evidence = input.links.evidenceIds
      .map((evidenceId) => input.index.evidence.get(evidenceId))
      .filter((item): item is ReviewAnalyticsFocusEvidence => Boolean(item))
      .slice(0, 6);

    return {
      id: this.focusItemId(input.groupCode, input.title, input.links),
      title: this.truncateText(input.title, 300),
      priority,
      priorityLabel: PRIORITY_LABELS[input.language][priority],
      riskZones,
      summary: this.truncateText(input.summary, 1_200),
      nextAction: this.truncateText(input.qaFocus, 1_200),
      owner: this.ownerFromLinks(input.links, input.language),
      ...(decisionQuestion
        ? { decisionQuestion: this.truncateText(decisionQuestion, 1_000) }
        : {}),
      qaFocus: this.truncateText(input.qaFocus, 1_200),
      pmAnalystFocus: this.truncateText(input.pmAnalystFocus, 1_200),
      businessImpact: this.truncateText(input.businessImpact, 1_200),
      preventedFailure: this.truncateText(input.preventedFailure, 1_200),
      unlocks: this.unlocksFromLinks(input.links, input.language),
      sourceIssueIds: [...input.links.linkedFindingIds, ...input.links.linkedQuestionIds],
      sourceIssueTitles: input.links.linkedItems
        .map((item) => this.truncateText(item.title, 260))
        .slice(0, 8),
      evidence,
    };
  }

  private ownerFromLinks(
    links: ValidatedFocusLinks,
    language: FocusLanguage,
  ): string {
    if (links.linkedItems.some((item) => item.section === "dependencies")) {
      return language === "en" ? "Integration owner" : "Владелец интеграции";
    }

    if (
      links.linkedItems.some((item) =>
        item.section === "ambiguities" ||
        item.section === "gaps" ||
        item.section === "nonTestableAreas" ||
        item.section === "questions"
      )
    ) {
      return language === "en" ? "PM/analyst" : "PM/аналитик";
    }

    return language === "en" ? "QA lead" : "QA lead";
  }

  private decisionQuestionFromLinks(links: ValidatedFocusLinks): string | null {
    const question = links.linkedItems.find((item) => item.section === "questions");
    return question?.title ?? null;
  }

  private unlocksFromLinks(
    links: ValidatedFocusLinks,
    language: FocusLanguage,
  ): readonly string[] {
    const sections = new Set(links.linkedItems.map((item) => item.section));
    const values: string[] = [];

    if (sections.has("questions") || sections.has("ambiguities") || sections.has("gaps")) {
      values.push(
        language === "en"
          ? "Clear acceptance criteria"
          : "Явные acceptance criteria",
      );
    }

    if (sections.has("dependencies")) {
      values.push(
        language === "en"
          ? "Stable integration checks"
          : "Стабильные интеграционные проверки",
      );
    }

    if (sections.has("risks") || sections.has("contradictions")) {
      values.push(
        language === "en"
          ? "Release risk reduction"
          : "Снижение релизного риска",
      );
    }

    values.push(
      language === "en"
        ? "Focused QA start"
        : "Фокусный старт QA",
    );

    return this.unique(values).slice(0, 4);
  }

  private group(
    id: string,
    title: string,
    subtitle: string,
    items: readonly ReviewAnalyticsFocusItem[],
  ): ReviewAnalyticsFocusGroup | null {
    if (items.length === 0) {
      return null;
    }

    return {
      id,
      title,
      subtitle,
      items: items.slice(0, 5),
    };
  }

  private priorityFromLinks(links: ValidatedFocusLinks): ReviewAnalyticsFocusPriority {
    const severities = links.linkedItems.map((item) => item.severity);
    if (severities.includes("critical")) return "critical";
    if (severities.includes("high")) return "high";
    if (severities.includes("medium")) return "medium";
    return "low";
  }

  private riskZonesFromLinks(
    links: ValidatedFocusLinks,
    language: FocusLanguage,
  ): readonly string[] {
    const values = links.linkedItems.map((item) => SECTION_LABELS[item.section][language]);
    return this.unique(values).slice(0, 6);
  }

  private pmFocusFromLinks(
    links: ValidatedFocusLinks,
    language: FocusLanguage,
  ): string {
    const question = links.linkedItems.find((item) => item.section === "questions");
    if (question) {
      return language === "en"
        ? `Resolve the linked question before QA treats this behavior as accepted: ${question.title}`
        : `Закрыть связанный вопрос до того, как QA будет считать поведение принятым: ${question.title}`;
    }

    return language === "en"
      ? "Confirm that the linked accepted review items describe the intended product behavior and release criteria."
      : "Подтвердить, что связанные принятые review items описывают целевое продуктовое поведение и релизные критерии.";
  }

  private impactFromLinks(
    links: ValidatedFocusLinks,
    fallback: string,
  ): string {
    return links.linkedItems.find((item) => item.impact)?.impact ?? fallback;
  }

  private preventedFailureFromLinks(
    links: ValidatedFocusLinks,
    language: FocusLanguage,
  ): string {
    const strongest = links.linkedItems[0];
    if (!strongest) {
      return language === "en"
        ? "Prevents testing from starting without source-backed acceptance criteria."
        : "Предотвращает старт тестирования без подтверждённых источниками acceptance criteria.";
    }

    return language === "en"
      ? `Prevents missing the accepted ${SECTION_LABELS[strongest.section][language]} item: ${strongest.title}`
      : `Предотвращает пропуск принятого пункта из секции «${SECTION_LABELS[strongest.section][language]}»: ${strongest.title}`;
  }

  private focusItemId(
    groupCode: string,
    title: string,
    links: ValidatedFocusLinks,
  ): string {
    const hash = createHash("sha256")
      .update(
        [
          groupCode,
          title,
          ...links.linkedFindingIds,
          ...links.linkedQuestionIds,
          ...links.evidenceIds,
        ].join("\u0000"),
      )
      .digest("hex")
      .slice(0, 16);

    return `review-focus-llm:${groupCode}:${hash}`;
  }

  private compareFindingInputs(
    left: RequirementsReviewQaFocusSourceItem,
    right: RequirementsReviewQaFocusSourceItem,
  ): number {
    const severityDelta = SEVERITY_WEIGHT[right.severity] - SEVERITY_WEIGHT[left.severity];
    if (severityDelta !== 0) {
      return severityDelta;
    }

    const sectionDelta =
      SECTION_WEIGHT[right.section as RequirementsReviewFindingSection] -
      SECTION_WEIGHT[left.section as RequirementsReviewFindingSection];
    if (Number.isFinite(sectionDelta) && sectionDelta !== 0) {
      return sectionDelta;
    }

    return left.id.localeCompare(right.id);
  }

  private ownerHintLabel(
    ownerHint: RequirementsReviewQaClarificationBlockerItem["ownerHint"],
    language: FocusLanguage,
  ): string {
    return OWNER_HINT_LABELS[ownerHint][language];
  }

  private reviewId(review: RequirementsReviewArtifact): string {
    return createHash("sha256")
      .update(
        [
          review.taskSummary.title,
          review.taskSummary.goal,
          String(FINDING_SECTIONS.reduce((sum, section) => sum + review[section].length, 0)),
          String(review.questions.length),
        ].join("\u0000"),
      )
      .digest("hex")
      .slice(0, 16);
  }

  private truncateText(value: string | undefined, max: number): string {
    const text = (value ?? "").replace(/\s+/g, " ").trim();
    return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 3))}...`;
  }

  private unique(values: readonly string[]): readonly string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const value of values) {
      const text = value.trim();
      if (!text || seen.has(text)) continue;
      seen.add(text);
      result.push(text);
    }
    return result;
  }
}
