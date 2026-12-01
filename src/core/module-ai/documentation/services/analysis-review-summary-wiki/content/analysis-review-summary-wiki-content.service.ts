import { Injectable } from "@nestjs/common";

import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
} from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { AnalysisDocumentationSourceReference } from "../../../types/analysis-documentation/analysis-documentation.types";

@Injectable()
export class AnalysisReviewSummaryWikiContentService {
  render(
    input: Readonly<{
      title: string;
      review: RequirementsReviewArtifact | null;
      sourceReferences: readonly AnalysisDocumentationSourceReference[];
    }>,
  ): string {
    const review = input.review;
    if (!review) {
      return `# ${input.title}\n\nReview требований не был сформирован.`;
    }

    return [
      `# ${input.title}`,
      "",
      "> Краткая QA-навигация по задаче: понять продуктовый сценарий, начать проверку с правильного места и не пропустить дорогие риски.",
      "",
      "## Кратко о задаче",
      ...this.renderTaskBrief(review),
      "",
      "## Что входит в scope",
      ...this.renderScopeBrief(
        this.cleanScopeItems(review.taskSummary.scope),
        this.sourceBriefs(input.sourceReferences),
      ),
      "",
      "## С чего начать проверку",
      ...this.renderChecklist(
        this.primaryQaStartItems(review),
        this.qaFocusFallback(review),
        "Сначала сверить основной сценарий, открытые вопросы и ограничения scope.",
      ),
      "",
      ...this.renderOptionalListSection(
        "## Где проходит сценарий",
        this.cleanSystemsItems(review.taskSummary.systems),
      ),
      "## Что может дорого стоить",
      ...this.renderKeyFindings(review),
      "",
      "## Что нужно уточнить",
      ...this.renderQuestions(review.questions),
      "",
      "## Источники",
      ...this.renderSources(input.sourceReferences),
    ].join("\n");
  }

  private renderTaskBrief(
    review: RequirementsReviewArtifact,
  ): readonly string[] {
    const taskGoal = this.cleanBodyText(review.taskSummary.goal);
    const executiveSummary = this.isInternalAnalysisText(
      review.executiveSummary,
    )
      ? ""
      : this.cleanBodyText(review.executiveSummary);
    const scenarioItems = this.cleanScopeItems(review.taskSummary.scope).slice(
      0,
      4,
    );
    const firstChecks = this.primaryQaStartItems(review).slice(0, 3);
    const taskContext = [taskGoal, executiveSummary]
      .map((value) => this.cleanBodyText(value))
      .filter((value) => value && !this.isInternalAnalysisText(value))
      .map((value) => this.truncate(value, 620))
      .filter((value, index, array) => value && array.indexOf(value) === index)
      .slice(0, 2);
    const qaActions =
      firstChecks.length > 0
        ? firstChecks
        : this.qaFocusFallback(review).slice(0, 3);
    const scenario =
      scenarioItems.length > 0
        ? scenarioItems
        : taskContext.length > 0
          ? [`Проверить целевой продуктовый сценарий: ${taskContext[0]}`]
          : [
              "Scope требует уточнения по исходной задаче и связанным материалам.",
            ];

    return [
      "**Что нужно сделать QA**",
      ...this.renderChecklist(
        qaActions,
        [],
        taskContext[0]
          ? `Проверить целевой сценарий задачи: ${taskContext[0]}`
          : "Начать с основного пользовательского пути и открытых вопросов ниже.",
      ),
      "",
      "**Какой сценарий проверяем**",
      ...scenario.map(
        (item) => `- ${this.truncate(this.cleanBodyText(item), 260)}`,
      ),
      "",
      "**Что важно проверить первым**",
      ...this.renderChecklist(
        firstChecks,
        qaActions,
        "Начать с основного пользовательского пути и открытых вопросов ниже.",
      ),
    ];
  }

  private renderScopeBrief(
    items: readonly string[],
    fallbackItems: readonly string[],
  ): readonly string[] {
    const values = items.length > 0 ? items : fallbackItems;
    if (values.length === 0) {
      return [
        "- **Scope не выделен:** начни с исходной задачи и связанных материалов в источниках ниже.",
      ];
    }

    const groups = [
      {
        label: "Основной сценарий",
        values: this.pickByKeywords(values, [
          "сценар",
          "передач",
          "созда",
          "отправ",
          "открыт",
          "выдач",
          "crud",
        ]),
      },
      {
        label: "Данные и ввод",
        values: this.pickByKeywords(values, [
          "фото",
          "голос",
          "влож",
          "счет",
          "счёт",
          "тариф",
          "знач",
          "показан",
          "номер",
        ]),
      },
      {
        label: "Каналы и платформы",
        values: this.pickByKeywords(values, [
          "чат",
          "webview",
          "мобиль",
          "алиса",
          "telegram",
          "бот",
          "ios",
          "android",
        ]),
      },
      {
        label: "Ограничения и rollout",
        values: this.pickByKeywords(values, [
          "feature",
          "flag",
          "роль",
          "доступ",
          "beta",
          "бета",
          "tenant",
          "uid",
          "релиз",
        ]),
      },
    ].filter((group) => group.values.length > 0);
    const seenGroupItems = new Set<string>();
    const uniqueGroups = groups
      .map((group) => ({
        ...group,
        values: group.values.filter((item) => {
          const key = this.normalizeComparable(item);
          if (!key || seenGroupItems.has(key)) return false;

          seenGroupItems.add(key);
          return true;
        }),
      }))
      .filter((group) => group.values.length > 0);

    if (uniqueGroups.length === 0) {
      return values
        .slice(0, 8)
        .map((item) => `- ${this.truncate(this.cleanBodyText(item), 260)}`);
    }

    return uniqueGroups
      .flatMap((group) => [
        `**${group.label}**`,
        ...group.values
          .slice(0, 4)
          .map((item) => `- ${this.truncate(this.cleanBodyText(item), 220)}`),
        "",
      ])
      .filter((line, index, lines) => line || lines[index + 1]);
  }

  private renderKeyFindings(
    review: RequirementsReviewArtifact,
  ): readonly string[] {
    const findings = [
      ...review.criticalChecks,
      ...review.risks,
      ...review.contradictions,
      ...review.ambiguities,
      ...review.gaps,
      ...review.dependencies,
      ...review.nonTestableAreas,
    ];

    const deduped = this.deduplicateFindings(findings);

    return deduped.length > 0
      ? deduped.slice(0, 8).flatMap((finding) => this.renderFinding(finding))
      : [
          "- Sova не выделила явных рисков, но QA всё равно стоит сверить исходники и связанные задачи.",
        ];
  }

  private renderFinding(finding: RequirementsFinding): readonly string[] {
    const title = this.cleanFindingTitle(finding.title);
    const description = this.cleanBodyText(finding.description);
    const lines = [`### ${this.severityLabel(finding.severity)}: ${title}`];

    if (!this.isDuplicatedMeaning(title, description)) {
      lines.push(`- **Почему важно:** ${this.truncate(description, 300)}`);
    }

    return lines;
  }

  private renderQuestions(
    questions: readonly RequirementsQuestion[],
  ): readonly string[] {
    if (questions.length === 0) {
      return [
        "- Явные открытые вопросы не выделены. Если в источниках мало описания, QA стоит уточнить ожидаемое поведение у постановщика.",
      ];
    }

    return questions
      .filter((question) => !this.isInternalAnalysisText(question.question))
      .slice(0, 12)
      .map((question) => {
        const text = this.cleanBodyText(question.question);
        const rationale = this.cleanBodyText(question.rationale);
        return this.isDuplicatedMeaning(text, rationale)
          ? `- **${this.truncate(text, 300)}**`
          : `- **${this.truncate(text, 300)}**: ${this.truncate(rationale, 240)}`;
      });
  }

  private renderOptionalListSection(
    title: string,
    items: readonly string[],
  ): readonly string[] {
    return items.length > 0
      ? [
          title,
          ...items.map(
            (item) => `- ${this.truncate(this.cleanBodyText(item), 240)}`,
          ),
          "",
        ]
      : [];
  }

  private renderList(
    items: readonly string[],
    fallbackItems: readonly string[],
    empty: string,
  ): readonly string[] {
    const values = items.length > 0 ? items : fallbackItems;
    return values.length > 0
      ? values.map(
          (item) => `- ${this.truncate(this.cleanBodyText(item), 260)}`,
        )
      : [`- ${empty}`];
  }

  private renderChecklist(
    items: readonly string[],
    fallbackItems: readonly string[],
    empty: string,
  ): readonly string[] {
    const values = (items.length > 0 ? items : fallbackItems).slice(0, 8);
    return values.length > 0
      ? values.map(
          (item) => `- [ ] ${this.truncate(this.cleanBodyText(item), 240)}`,
        )
      : [`- [ ] ${empty}`];
  }

  private primaryQaStartItems(
    review: RequirementsReviewArtifact,
  ): readonly string[] {
    const focusItems = (review.reviewAnalyticsFocus?.groups ?? [])
      .filter((group) => group.id === "review-focus-group:qaStart")
      .flatMap((group) => group.items)
      .map((item) => item.qaFocus || item.title)
      .map((item) => this.cleanBodyText(item))
      .filter(Boolean);

    return this.cleanQaFocusItems([
      ...focusItems,
      ...review.taskSummary.qaFocus,
    ]);
  }

  private qaFocusFallback(
    review: RequirementsReviewArtifact,
  ): readonly string[] {
    return [
      ...review.criticalChecks.map((finding) => finding.title),
      ...review.risks.map((finding) => finding.title),
      ...review.gaps.map((finding) => finding.title),
    ].map((item) => this.cleanFindingTitle(item));
  }

  private sourceBriefs(
    references: readonly AnalysisDocumentationSourceReference[],
  ): readonly string[] {
    return references
      .map((reference) => reference.summary)
      .filter((summary) => summary && summary !== "Нет текстового описания.")
      .map((summary) => this.cleanBodyText(summary))
      .filter((summary) => !this.isNoisyScopeItem(summary))
      .slice(0, 8);
  }

  private cleanScopeItems(items: readonly string[]): readonly string[] {
    return this.cleanDistinctItems(items)
      .filter((item) => !this.isNoisyScopeItem(item))
      .slice(0, 10);
  }

  private cleanQaFocusItems(items: readonly string[]): readonly string[] {
    return this.cleanDistinctItems(items)
      .filter((item) => !this.isGenericQaItem(item))
      .slice(0, 8);
  }

  private cleanSystemsItems(items: readonly string[]): readonly string[] {
    return this.cleanDistinctItems(items)
      .filter((item) => !this.isNoisyScopeItem(item))
      .filter((item) => item.length >= 4)
      .slice(0, 8);
  }

  private pickByKeywords(
    values: readonly string[],
    keywords: readonly string[],
  ): readonly string[] {
    return values.filter((value) => {
      const lower = value.toLocaleLowerCase("ru");
      return keywords.some((keyword) => lower.includes(keyword));
    });
  }

  private cleanDistinctItems(items: readonly string[]): readonly string[] {
    const result: string[] = [];
    const seen = new Set<string>();

    for (const rawItem of items) {
      if (this.isInternalAnalysisText(rawItem) || /^\s*[—-]/u.test(rawItem)) {
        continue;
      }

      const item = this.cleanBodyText(rawItem);
      const key = item.toLocaleLowerCase("ru");
      if (!item || seen.has(key)) continue;

      seen.add(key);
      result.push(item);
    }

    return result;
  }

  private deduplicateFindings(
    findings: readonly RequirementsFinding[],
  ): readonly RequirementsFinding[] {
    const result: RequirementsFinding[] = [];
    const seen = new Set<string>();
    const severityWeight: Record<RequirementsFinding["severity"], number> = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
    };

    for (const finding of [...findings].sort(
      (left, right) =>
        severityWeight[left.severity] - severityWeight[right.severity],
    )) {
      const title = this.cleanFindingTitle(finding.title);
      const key = title.toLocaleLowerCase("ru");
      if (!title || this.isInternalAnalysisText(title) || seen.has(key))
        continue;

      seen.add(key);
      result.push(finding);
    }

    return result;
  }

  private isNoisyScopeItem(value: string): boolean {
    const lower = value.toLocaleLowerCase("ru");
    const compact = lower.replace(/[^\p{L}\p{N}]+/gu, "");
    return [
      "chunk",
      "чанк",
      "ledger",
      "sova qa",
      "tracker задачи",
      "tracker задача",
      "задачи tracker",
      "задача tracker",
      "рассмотрено",
      "scope выглядит",
      "coverage:",
      "degraded",
      "sparse",
      "репозиторий",
      "ci/cd",
    ].some((marker) => lower.includes(marker)) ||
      /^trackerзадач[аи]$/u.test(compact) ||
      /^задач[аи]tracker$/u.test(compact);
  }

  private isGenericQaItem(value: string): boolean {
    const lower = value.toLocaleLowerCase("ru");
    return (
      this.isNoisyScopeItem(value) ||
      lower ===
        "проверить критичные сценарии, открытые вопросы, зависимости и нетестируемые зоны."
    );
  }

  private isInternalAnalysisText(value: string): boolean {
    const lower = value.toLocaleLowerCase("ru");
    return [
      "sova выполнила",
      "разобрать evidence чанка",
      "разработать evidence chunk",
      "analyze the chunk evidence",
      "review items по требованиям",
      "requirements-review items",
      "publishable review items",
      "qa-сигнал уровня чанка",
      "findings и questions чанка",
      "chunk ledger",
      "чанк 1",
      "чанк 2",
      "чанк 3",
      "чанк 4",
      "чанк 5",
      "chunk 1",
      "chunk 2",
      "chunk 3",
      "chunk 4",
      "chunk 5",
      "scope выглядит sparse",
      "0 failed",
      "degraded",
    ].some((marker) => lower.includes(marker));
  }

  private isDuplicatedMeaning(left: string, right: string): boolean {
    const normalizedLeft = this.normalizeComparable(left);
    const normalizedRight = this.normalizeComparable(right);
    return (
      normalizedLeft.length > 0 &&
      (normalizedLeft === normalizedRight ||
        normalizedRight.includes(normalizedLeft) ||
        normalizedLeft.includes(normalizedRight))
    );
  }

  private normalizeComparable(value: string): string {
    return this.cleanBodyText(value)
      .toLocaleLowerCase("ru")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  private renderSources(
    references: readonly AnalysisDocumentationSourceReference[],
  ): readonly string[] {
    if (references.length === 0) return ["- Источники не найдены."];

    return [
      "| # | Тип | Источник |",
      "| --- | --- | --- |",
      ...references.slice(0, 12).map((reference, index) => {
        const label = this.cleanTitle(reference.title);
        const source = reference.href ? `[${label}](${reference.href})` : label;
        return `| ${index + 1} | ${this.sourceTypeLabel(reference.sourceType)} | ${source} |`;
      }),
    ];
  }

  private severityLabel(severity: RequirementsFinding["severity"]): string {
    return {
      low: "Низкий приоритет",
      medium: "Средний приоритет",
      high: "Высокий приоритет",
      critical: "Критично",
    }[severity];
  }

  private sourceTypeLabel(
    sourceType: AnalysisDocumentationSourceReference["sourceType"],
  ): string {
    return {
      epic: "Root-задача",
      issue: "Связанная задача",
      comment: "Комментарий",
      wiki: "Wiki-документ",
      test_case: "Тест-кейс",
      external_doc: "Внешний источник",
    }[sourceType];
  }

  private cleanTitle(value: string): string {
    return (
      value
        .replace(/\b[A-Z][A-Z0-9]+-\d+\b\s*[:·-]?\s*/gu, "")
        .replace(/\s+/g, " ")
        .trim() || "источник"
    );
  }

  private cleanFindingTitle(value: string): string {
    return this.cleanBodyText(value)
      .replace(
        /^обязательная\s+(?:security-|safety\/eval\s*)?проверка\s*:?\s*/iu,
        "",
      )
      .replace(/^проверить\s*,?\s*что\s+/iu, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  private cleanBodyText(value: string): string {
    return value
      .replace(/\btracker:[A-Z][A-Z0-9]+-\d+\b/giu, "")
      .replace(/\btracker\s+задач[аи]?\b/giu, "")
      .replace(/\bзадач[аи]?\s+tracker\b/giu, "")
      .replace(/\b[A-Z][A-Z0-9]+-\d+\b\s*[:·-]?\s*/gu, "")
      .replace(/chunk ledger:[^.]+\.?/giu, "")
      .replace(/\bSOVA\b/gu, "Sova")
      .replace(/\s+—\s+/gu, ": ")
      .replace(/—/gu, "-")
      .replace(/[,;:.]\s*[,;:.]+/gu, ",")
      .replace(/(?:^|[\s,;])[,;:.]+(?=\s|$)/gu, " ")
      .replace(/\s+/g, " ")
      .replace(/^[,;:.\s-]+|[,;:.\s-]+$/gu, "")
      .trim();
  }

  private truncate(value: string, limit: number): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    if (normalized.length <= limit) return normalized;
    return `${normalized.slice(0, Math.max(0, limit - 1)).trim()}…`;
  }
}
