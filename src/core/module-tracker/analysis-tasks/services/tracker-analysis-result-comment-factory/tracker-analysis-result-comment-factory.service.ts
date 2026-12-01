import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type { AnalysisScopeResultArtifact } from "../../../../module-ai/analysis/types/analysis-result/analysis-result.types";
import type {
  RequirementsFinding,
  RequirementsQuestion,
  RequirementsReviewArtifact,
  ReviewSeverity,
} from "../../../../module-ai/analysis/types/requirements-review/requirements-review.types";
import type {
  GeneratedTestCase,
  TestCasesArtifact,
} from "../../../../module-ai/analysis/types/test-cases/test-cases.types";
import { AnalysisAgentMetadataService } from "../../../../module-ai/agent/services/analysis-agent-metadata/analysis-agent-metadata.service";
import { AnalysisMode } from "../../../../module-ai/sessions/types/analysis-mode/analysis-mode";
import type {
  AnalysisFailure,
  AnalysisSessionRecord,
} from "../../../../module-ai/sessions/types/analysis-session/analysis-session.types";
import {
  TRACKER_ANALYSIS_RESULT_COMMENT_PART_HEADER_RESERVE_CHARS,
  TRACKER_ANALYSIS_RESULT_MODE_LABELS,
} from "../../constants/tracker-analysis-result-publication/tracker-analysis-result-publication.constants";
import { splitTrackerMarkdownComment } from "../tracker-analysis-comment-splitter/tracker-analysis-comment-splitter.service";

const TRACKER_SUMMARY_MAX_FINDINGS = 6;
const TRACKER_SUMMARY_MAX_QUESTIONS = 5;
const TRACKER_SUMMARY_MAX_TEST_CASES = 6;
const TRACKER_SUMMARY_TEXT_LIMIT = 460;
const TRACKER_SUMMARY_TITLE_LIMIT = 160;

const SEVERITY_WEIGHT: Readonly<Record<ReviewSeverity, number>> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

@Injectable()
export class TrackerAnalysisResultCommentFactoryService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly agentMetadata: AnalysisAgentMetadataService,
  ) {}

  createCompleted(
    session: AnalysisSessionRecord,
    scope: AnalysisScopeResultArtifact,
  ): readonly string[] {
    const sections = [
      this.buildAgentModeBlock(session),
      this.buildCompletedSummary(session, scope),
      this.buildHumanSummary(scope, session.request.language),
    ].filter((section): section is string => Boolean(section?.trim()));

    return this.chunkSections(sections, session.request.language);
  }

  createFailed(
    session: AnalysisSessionRecord,
    sourceIssueKey: string,
    failure: AnalysisFailure,
  ): readonly string[] {
    const en = session.request.language === "en";
    return this.chunkSections([
      [
        en ? "## Sova · analysis failed" : "## Sova · анализ завершился ошибкой",
        "",
        `${en ? "- Source issue" : "- Исходная задача"}: \`${sourceIssueKey}\``,
        `${en ? "- Sova session" : "- Сессия Sova"}: \`${session.sessionId}\``,
        `${en ? "- Mode" : "- Режим"}: ${this.modeLabel(session.mode, session.request.language)}`,
        `${en ? "- Template" : "- Шаблон"}: \`${session.request.template.code}@${session.request.template.version}\``,
        `${en ? "- Sova result" : "- Результат в Sova"}: [${en ? "open analysis" : "открыть анализ"}](${this.buildProgressUrl(session.sessionId)})`,
        "",
        en ? "### Reason" : "### Причина",
        `${en ? "- Code" : "- Код"}: \`${failure.code}\``,
        `${en ? "- Message" : "- Сообщение"}: ${failure.message}`,
      ].join("\n"),
    ], session.request.language);
  }

  private buildAgentModeBlock(session: AnalysisSessionRecord): string {
    const agentMode = this.agentMetadata.build({
      mode: session.mode,
      modelSelection: session.request.modelSelection,
    });

    return [
      session.request.language === "en"
        ? "## Sova · agent analysis contour"
        : "## Sova · агентский контур анализа",
      "",
      session.request.language === "en"
        ? `- Agent mode: **${agentMode.executionMode === "external" ? "external models" : "internal models"}**`
        : `- Режим агента: **${agentMode.executionMode === "external" ? "внешние модели" : "внутренние модели"}**`,
      session.request.language === "en"
        ? "- Execution: multi-step plan, context acquisition, result generation and readiness verification."
        : "- Исполнение: многошаговый план, сбор контекста, генерация результата и проверка готовности.",
      "",
      session.request.language === "en"
        ? "### Agent route models"
        : "### Модели агентского маршрута",
      ...agentMode.models.map((model) =>
        session.request.language === "en"
          ? [
              `- ${model.providerScope === "external" ? "External" : "Internal"}: \`${model.modelId}\``,
              `  - Name: ${model.label}`,
              `  - Role: ${model.roleLabels.join(", ")}`,
              `  - Route: ${model.routeLabel}`,
            ].join("\n")
          : [
              `- ${model.providerScope === "external" ? "Внешняя" : "Внутренняя"}: \`${model.modelId}\``,
              `  - Название: ${model.label}`,
              `  - Роль: ${model.roleLabels.join(", ")}`,
              `  - Маршрут: ${model.routeLabel}`,
            ].join("\n"),
      ),
    ].join("\n");
  }

  private buildCompletedSummary(
    session: AnalysisSessionRecord,
    scope: AnalysisScopeResultArtifact,
  ): string {
    const reviewFindingsCount = scope.requirementsReview
      ? [
          ...scope.requirementsReview.risks,
          ...scope.requirementsReview.ambiguities,
          ...scope.requirementsReview.contradictions,
          ...scope.requirementsReview.gaps,
          ...scope.requirementsReview.dependencies,
          ...scope.requirementsReview.nonTestableAreas,
          ...scope.requirementsReview.criticalChecks,
        ].length
      : 0;
    const questionsCount = scope.requirementsReview?.questions.length ?? 0;
    const testCasesCount = scope.testCases?.cases.length ?? 0;

    const en = session.request.language === "en";

    return [
      en
        ? "## Sova · analysis result published"
        : "## Sova · результат анализа опубликован",
      "",
      `${en ? "- Source issue" : "- Исходная задача"}: \`${scope.trackerKey}\``,
      `${en ? "- Sova session" : "- Сессия Sova"}: \`${session.sessionId}\``,
      `${en ? "- Mode" : "- Режим"}: ${this.modeLabel(session.mode, session.request.language)}`,
      `${en ? "- Template" : "- Шаблон"}: \`${session.request.template.code}@${session.request.template.version}\``,
      `${en ? "- Sova result" : "- Результат в Sova"}: [${this.completedResultLinkLabel(session.mode, session.request.language)}](${this.buildCompletedResultUrl(session)})`,
      ...this.renderWikiPublication(scope, session.request.language),
      "",
      en ? "### Result composition" : "### Состав результата",
      `${en ? "- Requirements review findings" : "- Найдено наблюдений в ревью требований"}: **${reviewFindingsCount}**`,
      `${en ? "- Open questions" : "- Вопросов к постановке"}: **${questionsCount}**`,
      `${en ? "- Generated test cases" : "- Сгенерировано тест-кейсов"}: **${testCasesCount}**`,
      "",
      en
        ? "Tracker contains a short team summary. Full details, evidence and the complete test case set are available in Sova via the link above."
        : "В Tracker опубликована короткая сводка для команды. Полная детализация, evidence и полный набор тест-кейсов доступны в интерфейсе Sova по ссылке выше.",
    ].join("\n");
  }

  private renderWikiPublication(
    scope: AnalysisScopeResultArtifact,
    language: "ru" | "en",
  ): readonly string[] {
    const en = language === "en";
    const documentation = scope.documentation;
    const publication = documentation?.wikiPublication;
    if (!publication) {
      return [];
    }

    if (
      publication.status === "created" ||
      publication.status === "updated"
    ) {
      return publication.url
        ? [
            en
              ? `- Wiki documentation: [open page](${publication.url})`
              : `- Документация Wiki: [открыть страницу](${publication.url})`,
          ]
        : [`- ${en ? "Wiki documentation" : "Документация Wiki"}: ${publication.status}`];
    }

    const decision = documentation.draft.decision;
    if (publication.status === "not_requested") {
      return decision.status === "product_documentation"
        ? [
            en
              ? "- Wiki documentation: product draft prepared in Sova, write was not requested."
              : "- Документация Wiki: подготовлен продуктовый черновик в Sova, запись не запрашивалась.",
          ]
        : [`- ${en ? "Wiki documentation" : "Документация Wiki"}: ${decision.safeMessage}`];
    }

    return [
      `- ${en ? "Wiki documentation" : "Документация Wiki"}: ${publication.safeMessage ?? publication.status}`,
    ];
  }

  private buildHumanSummary(
    scope: AnalysisScopeResultArtifact,
    language: "ru" | "en",
  ): string {
    return [
      scope.requirementsReview
        ? this.buildReviewHumanSummary(scope.requirementsReview, language)
        : null,
      scope.testCases
        ? this.buildTestCasesHumanSummary(scope.testCases, language)
        : null,
    ]
      .filter((section): section is string => Boolean(section?.trim()))
      .join("\n\n");
  }

  private buildReviewHumanSummary(
    review: RequirementsReviewArtifact,
    language: "ru" | "en",
  ): string {
    const en = language === "en";
    const findings = this.collectFindings(review, language);
    const prioritizedFindings = [...findings]
      .sort((left, right) => {
        const severityDelta =
          SEVERITY_WEIGHT[right.finding.severity] -
          SEVERITY_WEIGHT[left.finding.severity];
        return severityDelta === 0 ? left.index - right.index : severityDelta;
      })
      .slice(0, TRACKER_SUMMARY_MAX_FINDINGS);
    const questions = review.questions.slice(0, TRACKER_SUMMARY_MAX_QUESTIONS);

    return [
      en ? "## Requirements review highlights" : "## Что важно по ревью требований",
      "",
      en ? "### Summary" : "### Резюме",
      this.truncate(review.executiveSummary, TRACKER_SUMMARY_TEXT_LIMIT),
      "",
      en ? "### Priority observations" : "### Приоритетные наблюдения",
      prioritizedFindings.length > 0
        ? prioritizedFindings
            .map(({sectionTitle, finding}, index) =>
              [
                `${index + 1}. **[${finding.severity}] ${this.truncate(finding.title, TRACKER_SUMMARY_TITLE_LIMIT)}**`,
                `   - ${en ? "Area" : "Зона"}: ${sectionTitle}`,
                `   - ${en ? "Details" : "Суть"}: ${this.truncate(finding.description, TRACKER_SUMMARY_TEXT_LIMIT)}`,
              ].join("\n"),
            )
            .join("\n")
        : en
          ? "No significant observations found for the Tracker summary."
          : "Существенных наблюдений для Tracker-сводки не найдено.",
      "",
      en ? "### Open questions" : "### Вопросы к постановке",
      questions.length > 0
        ? questions
            .map((question, index) =>
              this.renderQuestion(question, index, language),
            )
            .join("\n")
        : en ? "No open questions." : "Вопросов к постановке нет.",
    ].join("\n");
  }

  private buildTestCasesHumanSummary(
    artifact: TestCasesArtifact,
    language: "ru" | "en",
  ): string {
    const en = language === "en";
    const cases = artifact.cases.slice(0, TRACKER_SUMMARY_MAX_TEST_CASES);

    return [
      en ? "## Test case highlights" : "## Что важно по тест-кейсам",
      "",
      `${en ? "Generated test cases" : "Сгенерировано тест-кейсов"}: **${artifact.cases.length}**.`,
      cases.length > 0
        ? [
            "",
            en ? "### First scenarios to review" : "### Первые сценарии для разбора",
            cases
              .map((testCase, index) =>
                this.renderTestCase(testCase, index, language),
              )
              .join("\n"),
          ].join("\n")
        : "",
    ].join("\n");
  }

  private collectFindings(
    review: RequirementsReviewArtifact,
    language: "ru" | "en",
  ): readonly Readonly<{
    sectionTitle: string;
    finding: RequirementsFinding;
    index: number;
  }>[] {
    const sections: readonly Readonly<{
      title: string;
      findings: readonly RequirementsFinding[];
    }>[] = [
      { title: language === "en" ? "Risks" : "Риски", findings: review.risks },
      {
        title: language === "en" ? "Ambiguities" : "Неоднозначности",
        findings: review.ambiguities,
      },
      {
        title: language === "en" ? "Contradictions" : "Противоречия",
        findings: review.contradictions,
      },
      { title: language === "en" ? "Gaps" : "Пробелы", findings: review.gaps },
      {
        title: language === "en" ? "Dependencies" : "Зависимости",
        findings: review.dependencies,
      },
      {
        title: language === "en" ? "Non-testable areas" : "Нетестируемые зоны",
        findings: review.nonTestableAreas,
      },
      {
        title: language === "en" ? "Critical checks" : "Критичные проверки",
        findings: review.criticalChecks,
      },
    ];
    let index = 0;

    return sections.flatMap((section) =>
      section.findings.map((finding) => ({
        sectionTitle: section.title,
        finding,
        index: index++,
      })),
    );
  }

  private renderQuestion(
    question: RequirementsQuestion,
    index: number,
    language: "ru" | "en",
  ): string {
    return [
      `${index + 1}. **${this.truncate(question.question, TRACKER_SUMMARY_TITLE_LIMIT)}**`,
      `   - ${language === "en" ? "Why clarify" : "Зачем уточнить"}: ${this.truncate(question.rationale, TRACKER_SUMMARY_TEXT_LIMIT)}`,
    ].join("\n");
  }

  private renderTestCase(
    testCase: GeneratedTestCase,
    index: number,
    language: "ru" | "en",
  ): string {
    return [
      `${index + 1}. **${testCase.id}: ${this.truncate(testCase.title, TRACKER_SUMMARY_TITLE_LIMIT)}**`,
      `   - ${language === "en" ? "Priority" : "Приоритет"}: ${testCase.priority}; ${language === "en" ? "type" : "тип"}: ${testCase.testType}`,
      `   - ${language === "en" ? "Objective" : "Цель"}: ${this.truncate(testCase.objective, TRACKER_SUMMARY_TEXT_LIMIT)}`,
    ].join("\n");
  }

  private truncate(value: string, limit: number): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    if (normalized.length <= limit) {
      return normalized;
    }

    return `${normalized.slice(0, Math.max(limit - 1, 0)).trim()}…`;
  }

  private chunkSections(
    sections: readonly string[],
    language: "ru" | "en",
  ): readonly string[] {
    const regularLimit = this.config.trackerLimits.maxCommentChars;
    const combined = sections
      .map((section) => section.trim())
      .filter(Boolean)
      .join("\n\n");
    const initialChunks = splitTrackerMarkdownComment(combined, regularLimit);

    if (initialChunks.length <= 1) {
      return initialChunks;
    }

    const multipartLimit = Math.max(
      1,
      regularLimit -
        TRACKER_ANALYSIS_RESULT_COMMENT_PART_HEADER_RESERVE_CHARS,
    );
    const chunks = splitTrackerMarkdownComment(combined, multipartLimit);

    return chunks.map(
      (chunk, index) =>
        `> Sova · ${language === "en" ? "part" : "часть"} ${index + 1} ${language === "en" ? "of" : "из"} ${chunks.length}\n\n${chunk}`,
    );
  }

  private completedResultLinkLabel(
    mode: AnalysisMode,
    language: "ru" | "en",
  ): string {
    if (language === "en") {
      return mode === AnalysisMode.TestCasesOnly
        ? "open test cases"
        : "open review";
    }

    return mode === AnalysisMode.TestCasesOnly
      ? "перейти к тест-кейсам"
      : "перейти к ревью";
  }

  private modeLabel(mode: AnalysisMode, language: "ru" | "en"): string {
    if (language !== "en") {
      return TRACKER_ANALYSIS_RESULT_MODE_LABELS[mode];
    }

    if (mode === AnalysisMode.TestCasesOnly) {
      return "Test cases";
    }

    return mode === AnalysisMode.RequirementsReview
      ? "Requirements review"
      : "Requirements review and test cases";
  }

  private buildProgressUrl(sessionId: string): string {
    return this.buildWebAppUrl(`analysis/${encodeURIComponent(sessionId)}`);
  }

  private buildCompletedResultUrl(session: AnalysisSessionRecord): string {
    const sessionId = encodeURIComponent(session.sessionId);
    const resultPath =
      session.mode === AnalysisMode.TestCasesOnly
        ? `analysis/${sessionId}/test-cases`
        : `analysis/${sessionId}/review`;

    return this.buildWebAppUrl(resultPath);
  }

  private buildWebAppUrl(path: string): string {
    return new URL(path, `${this.config.sovaWebAppBaseUrl}/`).toString();
  }
}
