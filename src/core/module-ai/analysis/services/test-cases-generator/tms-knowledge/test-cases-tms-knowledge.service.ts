import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { TmsKnowledgeReaderService } from "../../../../../module-test-management/tms-boundary/services/tms-knowledge-reader/tms-knowledge-reader.service";
import type { TmsKnowledgeTestCase } from "../../../../../module-test-management/tms-boundary/types/tms-knowledge/tms-knowledge.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { RequirementsReviewArtifact } from "../../../types/requirements-review/requirements-review.types";
import type {
  TestCasesTmsKnowledgeExample,
  TestCasesTmsKnowledgeProfile,
} from "../../../types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";

type ScoredKnowledgeCase = Readonly<{
  testCase: TmsKnowledgeTestCase;
  score: number;
  matchedSignals: readonly string[];
}>;

const STOP_WORDS = new Set([
  "для",
  "как",
  "при",
  "или",
  "над",
  "под",
  "что",
  "это",
  "его",
  "она",
  "они",
  "the",
  "and",
  "for",
  "with",
  "from",
  "this",
  "that",
  "issue",
  "epic",
  "задача",
  "эпик",
  "сделать",
  "добавить",
  "нужно",
  "надо",
  "будет",
  "через",
  "реализация",
  "доработка",
  "проверка",
]);

@Injectable()
export class TestCasesTmsKnowledgeService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly reader: TmsKnowledgeReaderService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async buildProfile(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
  ): Promise<TestCasesTmsKnowledgeProfile | null> {
    const config = this.config.tms.knowledge;
    if (!config.enabled || config.sources.length === 0) return null;

    const productSignals = this.resolveProductSignals(context, review);
    const filters = productSignals.slice(0, config.maxFiltersPerSource);
    const fetchedCases: TmsKnowledgeTestCase[] = [];
    const sourceFailures: string[] = [];

    for (const source of config.sources) {
      const sourceCases = new Map<string, TmsKnowledgeTestCase>();
      const effectiveFilters = filters.length > 0 ? filters : [null];
      for (const filter of effectiveFilters) {
        try {
          const cases = await this.reader.readCases({ source, filter });
          for (const testCase of cases) {
            const key = testCase.id ?? `${testCase.source.projectId}:${testCase.title}`;
            if (!sourceCases.has(key)) sourceCases.set(key, testCase);
          }
        } catch (error) {
          sourceFailures.push(`${source.label}:${filter ?? "unfiltered"}`);
          this.logger.warn("TMS knowledge source read failed", {
            module: "core/module-ai/analysis",
            operation: "tms_test_cases_knowledge_profile",
            sourceLabel: source.label,
            projectId: source.projectId,
            workspace: source.workspace,
            filter,
            code: "TMS_KNOWLEDGE_SOURCE_READ_FAILED",
            safeMessage:
              error instanceof Error
                ? error.message.replace(/\s+/g, " ").slice(0, 500)
                : "TMS knowledge source read failed",
          });
        }
      }

      if (
        sourceCases.size === 0 &&
        config.allowUnfilteredFallback &&
        effectiveFilters.some((filter) => filter !== null)
      ) {
        try {
          const cases = await this.reader.readCases({ source, filter: null });
          for (const testCase of cases) {
            const key = testCase.id ?? `${testCase.source.projectId}:${testCase.title}`;
            if (!sourceCases.has(key)) sourceCases.set(key, testCase);
          }
        } catch (error) {
          sourceFailures.push(`${source.label}:fallback`);
          this.logger.warn("TMS knowledge unfiltered fallback failed", {
            module: "core/module-ai/analysis",
            operation: "tms_test_cases_knowledge_profile",
            sourceLabel: source.label,
            projectId: source.projectId,
            workspace: source.workspace,
            code: "TMS_KNOWLEDGE_FALLBACK_READ_FAILED",
            safeMessage:
              error instanceof Error
                ? error.message.replace(/\s+/g, " ").slice(0, 500)
                : "TMS knowledge fallback read failed",
          });
        }
      }

      fetchedCases.push(...sourceCases.values());
    }

    const scored = fetchedCases
      .map((testCase) => this.scoreCase(testCase, productSignals))
      .filter((item) => item.score >= config.minScore)
      .sort((left, right) => right.score - left.score)
      .slice(0, config.maxMatches);

    if (scored.length === 0) {
      this.logger.info("TMS knowledge profile skipped: no matching reference test cases", {
        module: "core/module-ai/analysis",
        operation: "tms_test_cases_knowledge_profile",
        sourcesConfigured: config.sources.length,
        fetchedCasesCount: fetchedCases.length,
        productSignals: productSignals.slice(0, 12),
        sourceFailuresCount: sourceFailures.length,
      });
      return null;
    }

    const profile: TestCasesTmsKnowledgeProfile = {
      version: "tms-knowledge-v1",
      purpose:
        "Read-only reference profile. Use it to adapt senior QA style, product vocabulary and test-case structure. Never copy existing TMS cases.",
      productSignals: productSignals.slice(0, 20),
      sources: config.sources.map((source) => ({
        label: source.label,
        projectId: source.projectId,
        workspace: source.workspace,
        webUrl: source.webUrl,
      })),
      fetchedCasesCount: fetchedCases.length,
      matchedExamplesCount: scored.length,
      styleGuide: this.buildStyleGuide(scored),
      examples: scored.map((item) => this.toPromptExample(item)),
    };

    this.logger.info("TMS knowledge profile prepared", {
      module: "core/module-ai/analysis",
      operation: "tms_test_cases_knowledge_profile",
      sourcesConfigured: config.sources.length,
      fetchedCasesCount: fetchedCases.length,
      matchedExamplesCount: profile.matchedExamplesCount,
      productSignals: profile.productSignals.slice(0, 12),
      sourceLabels: profile.sources.map((source) => source.label),
      sourceFailuresCount: sourceFailures.length,
    });

    return profile;
  }

  private resolveProductSignals(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
  ): readonly string[] {
    const rootTasks = this.resolveRootTasks(context);
    const signalTexts = [
      ...rootTasks.flatMap((task) => [
        ...task.tags,
        task.title,
        task.description.slice(0, 2_000),
        task.key.split("-")[0] ?? "",
      ]),
      review?.taskSummary.title ?? "",
      review?.taskSummary.goal ?? "",
      ...(review?.taskSummary.scope ?? []),
      ...(review?.taskSummary.systems ?? []),
      ...(review?.taskSummary.qaFocus ?? []),
      context.aiContextText.slice(0, 12_000),
    ];

    const tokens = signalTexts.flatMap((text) => this.tokenize(text));
    return this.unique(tokens)
      .filter((token) => !STOP_WORDS.has(token))
      .slice(0, 40);
  }

  private resolveRootTasks(context: SourceContext): readonly SourceContext["trackerTasks"][number][] {
    const primary = new Set(context.sourceIndex.primarySourceIds);
    const roots = context.trackerTasks.filter((task) => primary.has(task.sourceId));
    return roots.length > 0 ? roots : context.trackerTasks.slice(0, 3);
  }

  private scoreCase(
    testCase: TmsKnowledgeTestCase,
    productSignals: readonly string[],
  ): ScoredKnowledgeCase {
    const haystack = this.normalizeText([
      testCase.title,
      testCase.description ?? "",
      ...testCase.preconditions,
      ...testCase.tags,
      ...testCase.steps.flatMap((step) => [step.action, step.expectedResult]),
      testCase.source.label,
      testCase.source.projectId,
    ].join("\n"));
    const matched: string[] = [];
    let score = 0;

    for (const signal of productSignals) {
      const normalized = this.normalizeText(signal);
      if (normalized.length < 3) continue;
      if (!haystack.includes(normalized)) continue;
      matched.push(signal);
      score += normalized.length >= 7 ? 2 : 1;
      if (testCase.title.toLowerCase().includes(normalized)) score += 2;
      if (testCase.tags.some((tag) => this.normalizeText(tag) === normalized)) score += 3;
    }

    if (this.looksMobile(productSignals) && /mobile|mob|ios|android|explore/i.test(testCase.source.label)) {
      score += 3;
      matched.push("mobile-source");
    }
    if (this.looksCrm(productSignals) && /crm|hq|admin|backoffice/i.test(testCase.source.label)) {
      score += 3;
      matched.push("crm-source");
    }

    return {
      testCase,
      score,
      matchedSignals: this.unique(matched).slice(0, 10),
    };
  }

  private buildStyleGuide(
    scored: readonly ScoredKnowledgeCase[],
  ): TestCasesTmsKnowledgeProfile["styleGuide"] {
    const examples = scored.map((item) => item.testCase);
    return {
      titlePatterns: this.unique(
        examples.map((item) => this.compact(item.title, 180)),
      ).slice(0, 8),
      commonPreconditions: this.unique(
        examples.flatMap((item) => item.preconditions.map((text) => this.compact(text, 240))),
      ).slice(0, 12),
      stepActionSamples: this.unique(
        examples.flatMap((item) => item.steps.map((step) => this.compact(step.action, 220))),
      ).slice(0, 12),
      expectedResultSamples: this.unique(
        examples.flatMap((item) => item.steps.map((step) => this.compact(step.expectedResult, 220))),
      ).slice(0, 12),
      vocabulary: this.unique(
        examples.flatMap((item) => [
          ...this.tokenize(item.title),
          ...item.tags.flatMap((tag) => this.tokenize(tag)),
        ]),
      )
        .filter((token) => !STOP_WORDS.has(token))
        .slice(0, 24),
    };
  }

  private toPromptExample(item: ScoredKnowledgeCase): TestCasesTmsKnowledgeExample {
    const testCase = item.testCase;
    return {
      exampleId: this.exampleId(testCase),
      sourceLabel: testCase.source.label,
      projectId: testCase.source.projectId,
      webUrl: testCase.source.webUrl,
      score: item.score,
      matchedSignals: item.matchedSignals,
      title: this.compact(testCase.title, 220),
      description: testCase.description ? this.compact(testCase.description, 400) : null,
      preconditions: testCase.preconditions.map((value) => this.compact(value, 240)).slice(0, 8),
      steps: testCase.steps.map((step) => ({
        action: this.compact(step.action, 240),
        expectedResult: this.compact(step.expectedResult, 240),
      })).slice(0, 8),
    };
  }

  private exampleId(testCase: TmsKnowledgeTestCase): string {
    const rawId = testCase.id ?? testCase.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
    return `${testCase.source.label}:${rawId.slice(0, 80)}`;
  }

  private looksMobile(signals: readonly string[]): boolean {
    return signals.some((signal) =>
      /\b(ios|android|mobile|мобил|приложен)\b/i.test(signal),
    );
  }

  private looksCrm(signals: readonly string[]): boolean {
    return signals.some((signal) =>
      /\b(crm|hq|admin|админ|кабинет|оператор)\b/i.test(signal),
    );
  }

  private tokenize(text: string): readonly string[] {
    return text
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, " ")
      .split(/[^\p{L}\p{N}_-]+/gu)
      .map((token) => token.trim())
      .filter((token) => token.length >= 3 && token.length <= 40);
  }

  private normalizeText(text: string): string {
    return text.toLowerCase().replace(/\s+/g, " ").trim();
  }

  private compact(value: string, maxChars: number): string {
    const cleaned = value.replace(/\s+/g, " ").trim();
    return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars - 1)}…` : cleaned;
  }

  private unique(values: readonly string[]): readonly string[] {
    return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  }
}
