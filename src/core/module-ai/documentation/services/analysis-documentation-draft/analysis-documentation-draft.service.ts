import { Injectable } from "@nestjs/common";

import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../../analysis/types/requirements-review/requirements-review.types";
import type {
  GeneratedTestCase,
  TestCasesArtifact,
} from "../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { AnalysisScopePlan } from "../../../sessions/types/analysis-scope/analysis-scope.types";
import { AnalysisDocumentationDecisionService } from "../analysis-documentation-decision/analysis-documentation-decision.service";
import type {
  AnalysisDocumentationDecision,
  AnalysisDocumentationDecisionSignal,
  AnalysisDocumentationDraftArtifact,
  AnalysisDocumentationSourceReference,
} from "../../types/analysis-documentation/analysis-documentation.types";

const MAX_SECTION_ITEMS = 12;
const MAX_REFERENCE_SUMMARY_CHARS = 240;
const MAX_LONG_TEXT_CHARS = 900;

@Injectable()
export class AnalysisDocumentationDraftService {
  public constructor(
    private readonly decisions: AnalysisDocumentationDecisionService,
  ) {}

  build(input: Readonly<{
    sessionId: string;
    language: "ru" | "en";
    plan: AnalysisScopePlan;
    context: SourceContext;
    requirementsReview: RequirementsReviewArtifact | null;
    testCases: TestCasesArtifact | null;
    titleOverride: string | null;
  }>): AnalysisDocumentationDraftArtifact {
    const generatedAt = new Date().toISOString();
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const title = input.titleOverride ?? rootTask?.title ?? input.plan.root.key;
    const references = this.buildSourceReferences(input.context, input.plan);
    const decision = this.decisions.decide({
      context: input.context,
      requirementsReview: input.requirementsReview,
      testCases: input.testCases,
    });

    return {
      format: "markdown",
      title,
      body:
        input.language === "en"
          ? this.renderBodyEn({
              ...input,
              title,
              sourceReferences: references,
              decision,
              generatedAt,
            })
          : this.renderBodyRu({
              ...input,
              title,
              sourceReferences: references,
              decision,
              generatedAt,
            }),
      decision,
      sourceReferences: references,
      generatedAt,
    };
  }

  private renderBodyRu(input: DraftRenderInput): string {
    if (input.decision.status !== "product_documentation") {
      const title =
        input.decision.status === "needs_human_review"
          ? "Требуется ручная проверка перед Wiki-документацией"
          : "Продуктовая Wiki-документация не требуется";

      return [
        `# ${input.title}`,
        "",
        "## Резюме Sova",
        ...this.renderSovaSummary(input),
        "",
        `## Решение: ${title}`,
        input.decision.safeMessage,
        "",
        "## Почему агент не должен публиковать продуктовую страницу автоматически",
        ...this.renderDecisionSignals(input.decision.signals),
        "",
        "## Что Sova всё равно обработала",
        ...this.renderScopeSummary(input.plan, input.context),
        "",
        "## Когда документацию стоит создать вручную",
        "- Если в задаче появятся явные бизнес-правила, пользовательские сценарии, acceptance criteria или тестируемые доменные инварианты.",
        "- Если продуктовый контекст находится в другой связанной задаче или внешнем документе, нужно привязать этот источник к запуску Sova.",
        "- Если нужно зафиксировать только техническую реализацию, лучше использовать engineering note, ADR или комментарий в Tracker.",
        "",
        "## Источники",
        ...this.renderSourceLinks(input.sourceReferences),
        "",
        "## Audit metadata",
        ...this.renderAuditMetadata(input),
      ].join("\n");
    }

    return [
      `# ${input.title}`,
      "",
      "> Документ фиксирует поведение продукта: что меняется, какой сценарий должен работать, какие правила и ограничения важны для команды.",
      "",
      "## Кратко",
      ...this.renderProductOverview(input),
      "",
      "## Scope и границы",
      ...this.renderBusinessContext(input),
      "",
      "## Сценарии поведения",
      "### Основной поток",
      ...this.renderScenarioSection(input.testCases, "positive"),
      "",
      "### Исключения и edge cases",
      ...this.renderScenarioSection(input.testCases, "negative"),
      "",
      "## Бизнес-правила",
      ...this.renderBusinessRules(input),
      "",
      "## Данные, статусы и интеграции",
      ...this.renderOperationalContext(input),
      "",
      "## QA и проверки",
      ...this.renderQaSection(input),
      "",
      "## Требует уточнения перед релизом",
      ...this.renderDocumentationClarifications(input.requirementsReview),
      "",
      "## Источники",
      ...this.renderSourceLinks(input.sourceReferences),
    ].join("\n");
  }

  private renderBodyEn(input: DraftRenderInput): string {
    if (input.decision.status !== "product_documentation") {
      const title =
        input.decision.status === "needs_human_review"
          ? "Human review is required before Wiki documentation"
          : "Product Wiki documentation is not required";

      return [
        `# ${input.title}`,
        "",
        "## Sova Summary",
        ...this.renderSovaSummaryEn(input),
        "",
        `## Decision: ${title}`,
        this.translateDecisionMessage(input.decision),
        "",
        "## Why Sova Should Not Publish A Product Page Automatically",
        ...this.renderDecisionSignalsEn(input.decision.signals),
        "",
        "## What Sova Still Processed",
        ...this.renderScopeSummaryEn(input.plan, input.context),
        "",
        "## When Documentation Should Be Created Manually",
        "- If the task later receives explicit business rules, user scenarios, acceptance criteria, or testable domain invariants.",
        "- If product context lives in another linked issue or external document, attach that source to the Sova run.",
        "- If the page should only capture technical implementation details, prefer an engineering note, ADR, or Tracker comment.",
        "",
        "## Sources",
        ...this.renderSourceLinksEn(input.sourceReferences),
        "",
        "## Audit Metadata",
        ...this.renderAuditMetadataEn(input),
      ].join("\n");
    }

    return [
      `# ${input.title}`,
      "",
      "> This document captures product behavior: what changes, which scenario must work, and which rules and constraints matter for the team.",
      "",
      "## Overview",
      ...this.renderProductOverviewEn(input),
      "",
      "## Scope And Boundaries",
      ...this.renderBusinessContextEn(input),
      "",
      "## Behavior Scenarios",
      "### Main Flow",
      ...this.renderScenarioSectionEn(input.testCases, "positive"),
      "",
      "### Exceptions And Edge Cases",
      ...this.renderScenarioSectionEn(input.testCases, "negative"),
      "",
      "## Business Rules",
      ...this.renderBusinessRulesEn(input),
      "",
      "## Data, Statuses And Integrations",
      ...this.renderOperationalContextEn(input),
      "",
      "## QA And Checks",
      ...this.renderQaSectionEn(input),
      "",
      "## Requires Clarification Before Release",
      ...this.renderDocumentationClarificationsEn(input.requirementsReview),
      "",
      "## Sources",
      ...this.renderSourceLinksEn(input.sourceReferences),
    ].join("\n");
  }

  private renderProductOverview(input: DraftRenderInput): readonly string[] {
    const summary = this.resolveProductSummary(input);
    const scope = this.uniqueCleanItems(input.requirementsReview?.taskSummary.scope ?? [], 5);
    const systems = this.uniqueCleanItems(input.requirementsReview?.taskSummary.systems ?? [], 5);
    const qaFocus = this.uniqueCleanItems(input.requirementsReview?.taskSummary.qaFocus ?? [], 4);

    return [
      "| Вопрос | Ответ |",
      "| --- | --- |",
      `| Что меняется | ${this.truncate(summary, 560)} |`,
      `| Какой пользовательский путь должен работать | ${scope.length > 0 ? scope.join("; ") : "Сценарий требует уточнения по исходным задачам."} |`,
      `| Какие системы участвуют | ${systems.length > 0 ? systems.join("; ") : "Системы и интеграции не выделены в источниках."} |`,
      `| Что важно подтвердить перед релизом | ${qaFocus.length > 0 ? qaFocus.join("; ") : "Нужно подтвердить основной сценарий, ограничения и открытые вопросы ниже."} |`,
    ];
  }

  private renderProductOverviewEn(input: DraftRenderInput): readonly string[] {
    const summary = this.resolveProductSummary(input);
    const scope = this.uniqueCleanItems(input.requirementsReview?.taskSummary.scope ?? [], 5);
    const systems = this.uniqueCleanItems(input.requirementsReview?.taskSummary.systems ?? [], 5);
    const qaFocus = this.uniqueCleanItems(input.requirementsReview?.taskSummary.qaFocus ?? [], 4);

    return [
      "| Question | Answer |",
      "| --- | --- |",
      `| What changes | ${this.truncate(summary, 560)} |`,
      `| Which user journey must work | ${scope.length > 0 ? scope.join("; ") : "The scenario requires clarification from source issues."} |`,
      `| Which systems are involved | ${systems.length > 0 ? systems.join("; ") : "Systems and integrations were not identified in the sources."} |`,
      `| What must be confirmed before release | ${qaFocus.length > 0 ? qaFocus.join("; ") : "Confirm the main scenario, constraints, and open questions below."} |`,
    ];
  }

  private renderBusinessContext(input: DraftRenderInput): readonly string[] {
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const goal = input.requirementsReview?.taskSummary.goal ?? rootTask?.description ?? rootTask?.title;

    return [
      `- **Root-задача:** ${input.plan.root.key}${rootTask?.title ? ` — ${this.clean(rootTask.title)}` : ""}.`,
      `- **Контекст:** ${this.truncate(goal ?? "Контекст требует уточнения по источникам.", 520)}`,
      ...this.orderTasksRootFirst(input.plan, input.context.trackerTasks)
        .slice(0, 5)
        .map((task) => `- **Связанная задача:** ${task.key}: ${this.clean(task.title || "без названия")}`),
    ];
  }

  private renderBusinessContextEn(input: DraftRenderInput): readonly string[] {
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const goal = input.requirementsReview?.taskSummary.goal ?? rootTask?.description ?? rootTask?.title;

    return [
      `- **Root issue:** ${input.plan.root.key}${rootTask?.title ? ` - ${this.clean(rootTask.title)}` : ""}.`,
      `- **Context:** ${this.truncate(goal ?? "Context requires clarification from the sources.", 520)}`,
      ...this.orderTasksRootFirst(input.plan, input.context.trackerTasks)
        .slice(0, 5)
        .map((task) => `- **Linked issue:** ${task.key}: ${this.clean(task.title || "untitled")}`),
    ];
  }

  private renderScenarioSection(
    testCases: TestCasesArtifact | null,
    flavor: "positive" | "negative",
  ): readonly string[] {
    const cases = this.pickScenarioCases(testCases, flavor);
    if (cases.length === 0) {
      return flavor === "positive"
        ? ["- Основной поток нужно подтвердить по acceptance criteria и тест-кейсам."]
        : ["- Исключения, ошибки и граничные случаи нужно уточнить перед релизом."];
    }

    return cases.map((testCase) =>
      `- **${this.clean(testCase.title)}**: ${this.truncate(testCase.objective, 260)}${this.renderSources(testCase.sourceIds)}`,
    );
  }

  private renderScenarioSectionEn(
    testCases: TestCasesArtifact | null,
    flavor: "positive" | "negative",
  ): readonly string[] {
    const cases = this.pickScenarioCases(testCases, flavor);
    if (cases.length === 0) {
      return flavor === "positive"
        ? ["- Confirm the main flow through acceptance criteria and test cases."]
        : ["- Clarify exceptions, failures, and boundaries before release."];
    }

    return cases.map((testCase) =>
      `- **${this.clean(testCase.title)}**: ${this.truncate(testCase.objective, 260)}${this.renderSources(testCase.sourceIds)}`,
    );
  }

  private renderBusinessRules(input: DraftRenderInput): readonly string[] {
    const rules = [
      ...(input.requirementsReview?.taskSummary.scope ?? []),
      ...this.extractBusinessSentences(this.collectSpecificationText(input.plan, input.context)),
    ];
    const items = this.uniqueCleanItems(rules, 8);
    return items.length > 0
      ? items.map((rule) => `- ${this.truncate(rule, 340)}`)
      : ["- Явные бизнес-правила не выделены; зафиксируйте их перед публикацией."];
  }

  private renderBusinessRulesEn(input: DraftRenderInput): readonly string[] {
    const rules = [
      ...(input.requirementsReview?.taskSummary.scope ?? []),
      ...this.extractBusinessSentences(this.collectSpecificationText(input.plan, input.context)),
    ];
    const items = this.uniqueCleanItems(rules, 8);
    return items.length > 0
      ? items.map((rule) => `- ${this.truncate(rule, 340)}`)
      : ["- Explicit business rules were not identified; capture them before publication."];
  }

  private renderOperationalContext(input: DraftRenderInput): readonly string[] {
    const systems = this.uniqueCleanItems(input.requirementsReview?.taskSummary.systems ?? [], 6);
    return systems.length > 0
      ? systems.map((system) => `- ${system}`)
      : ["- Интеграции, статусы и данные не выделены в источниках явно."];
  }

  private renderOperationalContextEn(input: DraftRenderInput): readonly string[] {
    const systems = this.uniqueCleanItems(input.requirementsReview?.taskSummary.systems ?? [], 6);
    return systems.length > 0
      ? systems.map((system) => `- ${system}`)
      : ["- Integrations, statuses, and data were not explicitly identified in the sources."];
  }

  private renderQaSection(input: DraftRenderInput): readonly string[] {
    const qaFocus = this.uniqueCleanItems(input.requirementsReview?.taskSummary.qaFocus ?? [], 8);
    const coverage = input.testCases?.cases.slice(0, 6).map((testCase) =>
      `- **${this.clean(testCase.title)}**: ${this.truncate(testCase.objective, 240)}`,
    ) ?? [];
    return [
      ...(qaFocus.length > 0 ? qaFocus.map((item) => `- ${item}`) : ["- Подтвердить основной пользовательский сценарий и открытые вопросы."]),
      ...coverage,
    ];
  }

  private renderQaSectionEn(input: DraftRenderInput): readonly string[] {
    const qaFocus = this.uniqueCleanItems(input.requirementsReview?.taskSummary.qaFocus ?? [], 8);
    const coverage = input.testCases?.cases.slice(0, 6).map((testCase) =>
      `- **${this.clean(testCase.title)}**: ${this.truncate(testCase.objective, 240)}`,
    ) ?? [];
    return [
      ...(qaFocus.length > 0 ? qaFocus.map((item) => `- ${item}`) : ["- Confirm the main user scenario and open questions."]),
      ...coverage,
    ];
  }

  private renderDocumentationClarifications(
    review: RequirementsReviewArtifact | null,
  ): readonly string[] {
    if (!review) return ["- Открытые вопросы не выделены."];

    const items = [
      ...this.findingLines(review.contradictions),
      ...this.findingLines(review.ambiguities),
      ...this.findingLines(review.gaps),
      ...this.findingLines(review.nonTestableAreas),
      ...this.questionLines(review.questions),
    ].slice(0, 10);

    return items.length > 0 ? items : ["- Критичных уточнений для документации не найдено."];
  }

  private renderDocumentationClarificationsEn(
    review: RequirementsReviewArtifact | null,
  ): readonly string[] {
    if (!review) return ["- No open questions were identified."];

    const items = [
      ...this.findingLines(review.contradictions),
      ...this.findingLines(review.ambiguities),
      ...this.findingLines(review.gaps),
      ...this.findingLines(review.nonTestableAreas),
      ...this.questionLines(review.questions),
    ].slice(0, 10);

    return items.length > 0 ? items : ["- No critical documentation clarifications were found."];
  }

  private renderSovaSummary(input: DraftRenderInput): readonly string[] {
    const imageCount = this.countImageAttachments(input.context);
    return [
      `- Scope: задач Tracker: ${input.context.trackerTasks.length}, комментариев: ${this.countComments(input.context)}, документов: ${input.context.documentationBindings.length}, evidence-сегментов: ${input.context.evidenceSegments.length}, изображений/скриншотов: ${imageCount}.`,
      `- Решение: ${input.decision.safeMessage}`,
    ];
  }

  private renderSovaSummaryEn(input: DraftRenderInput): readonly string[] {
    const imageCount = this.countImageAttachments(input.context);
    return [
      `- Scope: Tracker issues: ${input.context.trackerTasks.length}, comments: ${this.countComments(input.context)}, documents: ${input.context.documentationBindings.length}, evidence segments: ${input.context.evidenceSegments.length}, images/screenshots: ${imageCount}.`,
      `- Outcome: ${this.translateDecisionMessage(input.decision)}`,
    ];
  }

  private renderScopeSummary(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): readonly string[] {
    return this.orderTasksRootFirst(plan, context.trackerTasks)
      .slice(0, MAX_SECTION_ITEMS)
      .map((task) => `- ${task.key}: ${this.clean(task.title || "без названия")}. ${this.truncate(task.description || task.title, 220)}`);
  }

  private renderScopeSummaryEn(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): readonly string[] {
    return this.orderTasksRootFirst(plan, context.trackerTasks)
      .slice(0, MAX_SECTION_ITEMS)
      .map((task) => `- ${task.key}: ${this.clean(task.title || "untitled")}. ${this.truncate(task.description || task.title, 220)}`);
  }

  private renderDecisionSignals(
    signals: readonly AnalysisDocumentationDecisionSignal[],
  ): readonly string[] {
    if (signals.length === 0) return ["- Решающих сигналов не найдено."];
    return signals.map((signal) => `- ${signal.label}: ${this.renderSignalDetails(signal.details)}`);
  }

  private renderDecisionSignalsEn(
    signals: readonly AnalysisDocumentationDecisionSignal[],
  ): readonly string[] {
    if (signals.length === 0) return ["- No decision signals were found."];
    return signals.map((signal) => `- ${signal.label}: ${this.renderSignalDetails(signal.details)}`);
  }

  private renderSourceLinks(
    references: readonly AnalysisDocumentationSourceReference[],
  ): readonly string[] {
    if (references.length === 0) return ["- Источники не найдены."];
    return [
      "| # | Тип | Источник |",
      "| --- | --- | --- |",
      ...references.slice(0, MAX_SECTION_ITEMS).map((reference, index) => {
        const source = reference.href
          ? `[${this.clean(reference.title)}](${reference.href})`
          : this.clean(reference.title);
        return `| ${index + 1} | ${this.sourceTypeLabel(reference.sourceType)} | ${source} |`;
      }),
    ];
  }

  private renderSourceLinksEn(
    references: readonly AnalysisDocumentationSourceReference[],
  ): readonly string[] {
    if (references.length === 0) return ["- No sources were found."];
    return [
      "| # | Type | Source |",
      "| --- | --- | --- |",
      ...references.slice(0, MAX_SECTION_ITEMS).map((reference, index) => {
        const source = reference.href
          ? `[${this.clean(reference.title)}](${reference.href})`
          : this.clean(reference.title);
        return `| ${index + 1} | ${this.sourceTypeLabelEn(reference.sourceType)} | ${source} |`;
      }),
    ];
  }

  private renderAuditMetadata(input: DraftRenderInput): readonly string[] {
    return [
      `- Sova runId: \`${input.sessionId}\``,
      `- Root issue: \`${input.plan.root.key}\``,
      `- Scope: \`${input.plan.scopeId}\``,
      `- Generated at: ${input.generatedAt}`,
      "- Источник: draft подготовлен Sova agent по evidence из Tracker, комментариев, документации и test artifacts.",
    ];
  }

  private renderAuditMetadataEn(input: DraftRenderInput): readonly string[] {
    return [
      `- Sova runId: \`${input.sessionId}\``,
      `- Root issue: \`${input.plan.root.key}\``,
      `- Scope: \`${input.plan.scopeId}\``,
      `- Generated at: ${input.generatedAt}`,
      "- Source: draft prepared by Sova agent from Tracker evidence, comments, documentation, and test artifacts.",
    ];
  }

  private buildSourceReferences(
    context: SourceContext,
    plan: AnalysisScopePlan,
  ): readonly AnalysisDocumentationSourceReference[] {
    const taskRefs = context.trackerTasks.map((task) => ({
      sourceId: task.sourceId,
      sourceType: this.sourceTypeForTask(task, plan),
      title: `${task.key}: ${task.title || "без названия"}`,
      href: task.browserUrl,
      summary: this.truncate(task.description || task.title, MAX_REFERENCE_SUMMARY_CHARS),
    }));
    const commentRefs = context.trackerTasks.flatMap((task) =>
      task.comments.slice(0, MAX_SECTION_ITEMS).map((comment, index) => ({
        sourceId: `${task.sourceId}:comment:${index + 1}`,
        sourceType: "comment" as const,
        title: `${task.key} · комментарий ${index + 1}`,
        href: task.browserUrl,
        summary: this.truncate(comment.text, MAX_REFERENCE_SUMMARY_CHARS),
      })),
    );
    const docRefs = context.documentationBindings.map((binding) => ({
      sourceId: binding.documentation.sourceId,
      sourceType:
        binding.sourceKind === "wiki" ? ("wiki" as const) : ("external_doc" as const),
      title: this.documentTitle(binding.documentation.finalUrl),
      href: binding.documentation.finalUrl,
      summary: this.truncate(binding.documentation.text, MAX_REFERENCE_SUMMARY_CHARS),
    }));

    return [...taskRefs, ...commentRefs, ...docRefs];
  }

  private resolveRootTask(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): SourceContext["trackerTasks"][number] | null {
    return context.trackerTasks.find((task) => task.key === plan.root.key) ??
      context.trackerTasks[0] ??
      null;
  }

  private orderTasksRootFirst(
    plan: AnalysisScopePlan,
    tasks: SourceContext["trackerTasks"],
  ): readonly SourceContext["trackerTasks"][number][] {
    const rootKey = plan.root.key.toUpperCase();
    return [...tasks].sort((left, right) => {
      const leftIsRoot = left.key.toUpperCase() === rootKey;
      const rightIsRoot = right.key.toUpperCase() === rootKey;
      if (leftIsRoot === rightIsRoot) return 0;
      return leftIsRoot ? -1 : 1;
    });
  }

  private sourceTypeForTask(
    task: SourceContext["trackerTasks"][number],
    plan: AnalysisScopePlan,
  ): "epic" | "issue" {
    const type = (task.issueType ?? "").toLocaleLowerCase("ru");
    const isRoot = task.key.toUpperCase() === plan.root.key.toUpperCase();
    const hasChildRelations = task.links.some((link) => link.relation === "child");
    const looksLikeEpic = type.includes("epic") || type.includes("эпик");
    return isRoot && (looksLikeEpic || hasChildRelations) ? "epic" : "issue";
  }

  private resolveProductSummary(input: DraftRenderInput): string {
    const rootTask = this.resolveRootTask(input.plan, input.context);
    const parts = [
      input.requirementsReview?.taskSummary.goal,
      input.requirementsReview?.executiveSummary,
      rootTask?.description,
      rootTask?.title,
    ];
    const unique = this.uniqueCleanItems(parts.filter((value): value is string => Boolean(value)), 4);
    return unique.length > 0
      ? unique.join(" ")
      : "Продуктовый контекст требует уточнения по источникам.";
  }

  private collectSpecificationText(
    plan: AnalysisScopePlan,
    context: SourceContext,
  ): string {
    const orderedTasks = this.orderTasksRootFirst(plan, context.trackerTasks);
    return [
      ...orderedTasks.flatMap((task) => [task.title, task.description]),
      ...context.documentationBindings.map((binding) => binding.documentation.text),
      ...context.evidenceSegments.map((segment) => segment.quote),
    ].join("\n");
  }

  private extractBusinessSentences(value: string): readonly string[] {
    const needles = [
      "должен",
      "пользователь",
      "клиент",
      "статус",
      "оплат",
      "уведом",
      "acceptance",
      "criteria",
      "must",
      "customer",
      "user",
      "status",
    ];
    return value
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?。])\s+|;\s+/u)
      .map((sentence) => sentence.trim())
      .filter((sentence) => {
        const lower = sentence.toLocaleLowerCase("ru");
        return needles.some((needle) => lower.includes(needle));
      })
      .slice(0, 8);
  }

  private pickScenarioCases(
    testCases: TestCasesArtifact | null,
    flavor: "positive" | "negative",
  ): readonly GeneratedTestCase[] {
    const cases = testCases?.cases ?? [];
    const preferred = cases.filter((testCase) =>
      flavor === "negative"
        ? testCase.testType === "negative" || /ошиб|edge|fail|negative/i.test(testCase.title)
        : testCase.testType !== "negative",
    );
    return (preferred.length > 0 ? preferred : cases).slice(0, 5);
  }

  private findingLines(findings: readonly RequirementsFinding[]): readonly string[] {
    return findings.map((finding) =>
      `- **${this.clean(finding.title)}**: ${this.truncate(finding.description, 280)}${this.renderSources(finding.sourceIds)}`,
    );
  }

  private questionLines(questions: readonly RequirementsQuestion[]): readonly string[] {
    return questions.map((question) =>
      `- **${this.clean(question.question)}**: ${this.truncate(question.rationale, 240)}${this.renderSources(question.sourceIds)}`,
    );
  }

  private renderSources(sourceIds: readonly string[]): string {
    return sourceIds.length > 0 ? ` _(sources: ${sourceIds.slice(0, 4).join(", ")})_` : "";
  }

  private renderSignalDetails(
    details: Readonly<Record<string, string | number | boolean>>,
  ): string {
    const entries = Object.entries(details);
    if (entries.length === 0) return "детали отсутствуют";
    return entries
      .map(([key, value]) => `${key}: ${String(value)}`)
      .join(", ");
  }

  private sourceTypeLabel(
    sourceType: AnalysisDocumentationSourceReference["sourceType"],
  ): string {
    const labels: Record<AnalysisDocumentationSourceReference["sourceType"], string> = {
      epic: "Root-задача",
      issue: "Задача",
      comment: "Комментарий",
      wiki: "Wiki",
      test_case: "Тест-кейс",
      external_doc: "Документ",
    };
    return labels[sourceType];
  }

  private sourceTypeLabelEn(
    sourceType: AnalysisDocumentationSourceReference["sourceType"],
  ): string {
    const labels: Record<AnalysisDocumentationSourceReference["sourceType"], string> = {
      epic: "Root issue",
      issue: "Issue",
      comment: "Comment",
      wiki: "Wiki",
      test_case: "Test case",
      external_doc: "Document",
    };
    return labels[sourceType];
  }

  private translateDecisionMessage(decision: AnalysisDocumentationDecision): string {
    if (decision.status === "product_documentation") {
      return "Wiki documentation is applicable: the scope contains domain logic, business rules, or testable user scenarios.";
    }
    if (decision.status === "needs_human_review") {
      return "Wiki documentation requires human review before automatic publication.";
    }
    return "Wiki documentation was not created: the scope does not contain enough product requirements.";
  }

  private countComments(context: SourceContext): number {
    return context.trackerTasks.reduce(
      (total, task) => total + task.comments.length,
      0,
    );
  }

  private countImageAttachments(context: SourceContext): number {
    return context.trackerTasks.reduce(
      (total, task) =>
        total +
        task.attachments.filter((attachment) =>
          (attachment.contentType ?? "").toLowerCase().startsWith("image/"),
        ).length,
      0,
    );
  }

  private documentTitle(url: string): string {
    try {
      const parsed = new URL(url);
      return parsed.pathname.replace(/\/+$/, "").split("/").pop() || parsed.hostname;
    } catch {
      return url;
    }
  }

  private uniqueCleanItems(
    values: readonly string[],
    limit: number,
  ): readonly string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    for (const value of values) {
      const cleaned = this.clean(value);
      const key = cleaned.toLocaleLowerCase("ru");
      if (!cleaned || seen.has(key)) continue;
      seen.add(key);
      result.push(cleaned);
      if (result.length >= limit) break;
    }

    return result;
  }

  private truncate(value: string, maxChars: number): string {
    const normalized = this.clean(value);
    if (normalized.length <= maxChars) return normalized;
    return `${normalized.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
  }

  private clean(value: string): string {
    return value.replace(/\s+/g, " ").trim();
  }
}

type DraftRenderInput = Readonly<{
  sessionId: string;
  language: "ru" | "en";
  plan: AnalysisScopePlan;
  context: SourceContext;
  requirementsReview: RequirementsReviewArtifact | null;
  testCases: TestCasesArtifact | null;
  titleOverride: string | null;
  title: string;
  sourceReferences: readonly AnalysisDocumentationSourceReference[];
  decision: AnalysisDocumentationDecision;
  generatedAt: string;
}>;
