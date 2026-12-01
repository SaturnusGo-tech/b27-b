import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AiOutputError } from "../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import { SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED } from "../../../context/constants/source-context/source-context.constants";
import type { AnalysisTemplatePromptContext } from "../../../templates/types/analysis-template-topology/analysis-template-topology.types";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { AiModelSelection } from "../../types/ai-model-selection/ai-model-selection.types";
import type {
  AiArtifactOrchestrationRuntime,
  AiArtifactSourceLedger,
  AiChunkManifestEntry,
  AiCoverageMapEntry,
} from "../../types/ai-orchestration/ai-orchestration.types";
import { AI_EXTERNAL_AUTO_MODEL_ID } from "../../constants/ai-model-selection/ai-model-selection.constants";
import { buildTestCasesLowSpecificityRetrySuffix, buildTestCasesUnknownSourceRetrySuffix } from "../../constants/test-cases/test-cases.constants";
import { buildTestCasesPrompt } from "../../prompt/test-cases/test-cases.prompt";
import {
  testCasesArtifactSchema,
  testCasesJsonSchema,
} from "../../schema/test-cases/test-cases.schema";
import type { RequirementsReviewArtifact } from "../../types/requirements-review/requirements-review.types";
import type { TestCasesTmsKnowledgeProfile } from "../../types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";
import type {
  GeneratedTestCaseCustomFields,
  TestCasesArtifact,
  TestCasesCoveragePlan,
  TestCasesGenerationBudget,
  TestCasesGenerationResult,
} from "../../types/test-cases/test-cases.types";
import { AiChatCompletionsClient } from "../ai-chat-completions/ai-chat-completions.client";
import { AiCompletionTargetResolverService } from "../ai-completion-target-resolver/ai-completion-target-resolver.service";
import { TestCaseProductTitleNormalizerService } from "../test-case-product-title-normalizer/test-case-product-title-normalizer.service";
import { TestCasesMergeService } from "../test-cases-merge/test-cases-merge.service";
import { TestCasesSemanticValidatorService } from "../test-cases-semantic-validator/test-cases-semantic-validator.service";
import { TestCasesAcceptanceService } from "./acceptance/test-cases-acceptance.service";
import { TestCasesChunkedGenerationService } from "./chunked/test-cases-chunked-generation.service";
import { TestCasesTmsKnowledgeService } from "./tms-knowledge/test-cases-tms-knowledge.service";
import { TestCasesGroundingBriefService } from "./grounding/test-cases-grounding-brief.service";
import { TestCasesGenerationBudgetService } from "./budget/test-cases-generation-budget.service";
import { TestCasesCoveragePlanService } from "./coverage-plan/test-cases-coverage-plan.service";

const DEFAULT_MODEL_SELECTION: AiModelSelection = {
  mode: "external",
  modelId: AI_EXTERNAL_AUTO_MODEL_ID,
};

@Injectable()
export class TestCasesGeneratorService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly client: AiChatCompletionsClient,
    private readonly targetResolver: AiCompletionTargetResolverService,
    private readonly acceptance: TestCasesAcceptanceService,
    private readonly chunkedGeneration: TestCasesChunkedGenerationService,
    private readonly mergeService: TestCasesMergeService,
    private readonly titleNormalizer: TestCaseProductTitleNormalizerService,
    private readonly semanticValidator: TestCasesSemanticValidatorService,
    private readonly tmsKnowledge: TestCasesTmsKnowledgeService,
    private readonly groundingBriefs: TestCasesGroundingBriefService,
    private readonly budgets: TestCasesGenerationBudgetService,
    private readonly coveragePlans: TestCasesCoveragePlanService,
  ) {}

  async generate(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection = DEFAULT_MODEL_SELECTION,
  ): Promise<TestCasesArtifact> {
    const result = await this.generateWithAudit(
      context,
      review,
      promptContext,
      modelSelection,
    );
    return result.artifact;
  }

  async generateWithAudit(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection = DEFAULT_MODEL_SELECTION,
    preparedTmsKnowledgeProfile?: TestCasesTmsKnowledgeProfile | null,
    orchestrationRuntime?: AiArtifactOrchestrationRuntime<TestCasesGenerationResult> | null,
  ): Promise<TestCasesGenerationResult> {
    const tmsKnowledgeProfile =
      preparedTmsKnowledgeProfile === undefined
        ? await this.prepareTmsKnowledgeProfile(context, review)
        : preparedTmsKnowledgeProfile;

    try {
      return await this.generateOnce(
        context,
        review,
        promptContext,
        modelSelection,
        false,
        tmsKnowledgeProfile,
        orchestrationRuntime,
      );
    } catch (error) {
      if (!this.shouldRetryUnknownSource(error) && !this.shouldRetryLowSpecificity(error)) {
        throw error;
      }

      return this.generateOnce(
        context,
        review,
        promptContext,
        modelSelection,
        true,
        tmsKnowledgeProfile,
        orchestrationRuntime,
        this.shouldRetryLowSpecificity(error),
      );
    }
  }

  async prepareTmsKnowledgeProfile(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
  ): Promise<TestCasesTmsKnowledgeProfile | null> {
    return this.tmsKnowledge.buildProfile(context, review);
  }

  private async generateOnce(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    strictSourceRetry: boolean,
    tmsKnowledgeProfile: TestCasesTmsKnowledgeProfile | null,
    orchestrationRuntime?: AiArtifactOrchestrationRuntime<TestCasesGenerationResult> | null,
    strictSpecificityRetry = false,
  ): Promise<TestCasesGenerationResult> {
    const globalBudget = this.budgets.resolveGlobal(context);
    const chunked = await this.chunkedGeneration.generate(
      context,
      review,
      modelSelection,
      (chunkContext, chunkReview, chunkId, assignedModel, budget) =>
        this.generateSingleContextOnce(
          chunkContext,
          chunkReview,
          promptContext,
          modelSelection,
          strictSourceRetry,
          tmsKnowledgeProfile,
          strictSpecificityRetry,
          budget ?? globalBudget,
          chunkId,
          assignedModel,
        ),
      orchestrationRuntime,
    );

    const primaryResult = chunked ?? await this.generateSingleContextOnce(
      context,
      review,
      promptContext,
      modelSelection,
      strictSourceRetry,
      tmsKnowledgeProfile,
      strictSpecificityRetry,
      globalBudget,
    );

    return this.applyFinalAcceptance(
      primaryResult,
      context,
      review,
      modelSelection,
    );
  }

  private async generateSingleContextOnce(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    strictSourceRetry: boolean,
    tmsKnowledgeProfile: TestCasesTmsKnowledgeProfile | null,
    strictSpecificityRetry: boolean,
    budget: TestCasesGenerationBudget,
    chunkId?: string,
    assignedModel?: string,
  ): Promise<TestCasesGenerationResult> {
    const groundingBrief = this.groundingBriefs.build(
      context,
      review,
      tmsKnowledgeProfile,
      promptContext.language,
    );
    const coveragePlan = this.coveragePlans.build(
      context,
      review,
      tmsKnowledgeProfile,
      promptContext.language,
    );
    const basePrompt = buildTestCasesPrompt(
      context,
      review,
      promptContext,
      tmsKnowledgeProfile,
      groundingBrief,
      budget,
      coveragePlan,
    );
    const prompt = [
      basePrompt,
      strictSourceRetry
        ? buildTestCasesUnknownSourceRetrySuffix(promptContext.language)
        : "",
      strictSpecificityRetry
        ? buildTestCasesLowSpecificityRetrySuffix(promptContext.language)
        : "",
    ].filter(Boolean).join("\n");
    const request = {
      schemaName: "test_cases",
      schema: testCasesJsonSchema,
      prompt,
      modelSelection,
      metadata: {
        streamKind: "test_cases",
        chunkId,
        artifactStreamId: "test_cases",
        workflowNodeId: chunkId ?? "test-cases",
      },
    } as const;
    const raw = assignedModel
      ? await this.client.createStructuredObjectWithTarget(
          request,
          this.targetResolver.createTargetForRole("test_cases", assignedModel),
        )
      : await this.client.createStructuredObjectWithAudit(request);
    const primary = this.parseAndValidate(raw.output, context, coveragePlan);
    const normalized = this.titleNormalizer.normalize(primary, context);
    const compacted = this.budgets.compact(normalized, context, budget);

    return {
      artifact: this.withCoverageMetadata(compacted, context, []),
      aiOutboundAuditTrail: [
        ...(raw.outboundAudit ? [raw.outboundAudit] : []),
      ],
    };
  }

  private async applyFinalAcceptance(
    primaryResult: TestCasesGenerationResult,
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    modelSelection: AiModelSelection,
  ): Promise<TestCasesGenerationResult> {
    if (
      !this.config.ai.orchestration.finalReviewEnabled ||
      !primaryResult.artifact.cases.length
    ) {
      return primaryResult;
    }

    const request = {
      schemaName: "test_cases",
      schema: testCasesJsonSchema,
      prompt: this.buildFinalAcceptancePrompt(primaryResult.artifact, context, review),
      modelSelection,
      metadata: {
        streamKind: "final_artifact_review",
        artifactStreamId: "test_cases",
        workflowNodeId: "test-cases-final-acceptance",
      },
    } as const;

    const accepted = await this.acceptance.accept(
      request,
      context,
      modelSelection.mode === "external",
    );
    if (!accepted) {
      return primaryResult;
    }

    const merged = this.mergeService.mergeAcceptedEdits(primaryResult.artifact, accepted.artifact);
    const normalized = this.titleNormalizer.normalize(merged, context);
    const compacted = this.budgets.compact(
      normalized,
      context,
      this.budgets.resolveGlobal(context, primaryResult.artifact.chunkManifest?.length ?? 1),
    );
    return {
      artifact: this.withCoverageMetadata(
        compacted,
        context,
        primaryResult.artifact.chunkManifest ?? [],
      ),
      aiOutboundAuditTrail: [
        ...primaryResult.aiOutboundAuditTrail,
        ...accepted.aiOutboundAuditTrail,
      ],
    };
  }

  private buildFinalAcceptancePrompt(
    artifact: TestCasesArtifact,
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
  ): string {
    const sourceLedger = artifact.sourceLedger ?? this.buildSourceLedger(
      context,
      artifact.chunkManifest ?? [],
    );

    return [
      "Ты — финальный reviewer test cases Sova. Проверяй compact merged test_cases artifact, а не raw source context.",
      "Проверь duplicate cases, неверные product/functionality поля, developer-style wording, draft semantics и нарушение human QA style guide.",
      "Верни полноценный test_cases JSON artifact по контракту, но только для уже существующих cases из MERGED_TEST_CASES_ARTIFACT.",
      "Не добавляй новые cases и новые сценарии. Можно только переписать human wording, уточнить предусловия/шаги/expectedResult и удалить слабые дубли.",
      "RAW_CONTEXT_NOT_PROVIDED=true",
      "TEST_CASES_GENERATION_BUDGET:",
      JSON.stringify(this.budgets.resolveGlobal(context, artifact.chunkManifest?.length ?? 1)),
      "Final artifact must stay compact: do not expand beyond maxCount; remove duplicates and low-value variants instead.",
      "SOURCE_LEDGER:",
      JSON.stringify(sourceLedger),
      "REVIEW_SUMMARY_COMPACT:",
      JSON.stringify(review ? {
        executiveSummary: review.executiveSummary,
        qaFocus: review.taskSummary.qaFocus,
      } : null),
      "MERGED_TEST_CASES_ARTIFACT:",
      JSON.stringify(artifact),
    ].join("\n");
  }

  private withCoverageMetadata(
    artifact: TestCasesArtifact,
    context: SourceContext,
    manifest: readonly AiChunkManifestEntry[],
  ): TestCasesArtifact {
    return {
      ...artifact,
      sourceLedger: this.buildSourceLedger(context, manifest),
      coverageMap: this.buildCoverageMap(artifact, context, manifest),
      chunkManifest: manifest,
    };
  }

  private buildSourceLedger(
    context: SourceContext,
    manifest: readonly AiChunkManifestEntry[],
  ): AiArtifactSourceLedger {
    return {
      sourceCount: context.sourceIndex.usedSourceIds.length,
      sourceIds: context.sourceIndex.usedSourceIds,
      trackerTaskKeys: context.trackerTasks.map((task) => task.key),
      chunkIds: manifest.map((entry) => entry.chunkId),
      warnings: context.warnings.map((warning) => ({
        code: warning.code,
        sourceId: warning.sourceId ?? null,
      })),
      generatedAt: new Date().toISOString(),
    };
  }

  private buildCoverageMap(
    artifact: TestCasesArtifact,
    context: SourceContext,
    manifest: readonly AiChunkManifestEntry[],
  ): readonly AiCoverageMapEntry[] {
    const casesBySource = new Map<string, string[]>();
    for (const testCase of artifact.cases) {
      const sourceIds = testCase.trace?.sourceIds ?? testCase.sourceIds;
      for (const sourceId of sourceIds) {
        const refs = casesBySource.get(sourceId) ?? [];
        refs.push(testCase.id);
        casesBySource.set(sourceId, refs);
      }
    }

    const chunksBySource = new Map<string, AiChunkManifestEntry[]>();
    for (const entry of manifest) {
      for (const sourceId of entry.sourceIds) {
        const current = chunksBySource.get(sourceId) ?? [];
        current.push(entry);
        chunksBySource.set(sourceId, current);
      }
    }

    return context.sourceIndex.usedSourceIds.map((sourceId) => {
      const chunks = chunksBySource.get(sourceId) ?? [];
      const warnings = this.unique([
        ...context.warnings
          .filter((warning) => warning.sourceId === sourceId || !warning.sourceId)
          .map((warning) => warning.code),
        ...chunks.flatMap((chunk) => chunk.warnings),
      ]);
      const testCaseRefs = this.unique(casesBySource.get(sourceId) ?? []);
      const chunkRefs = this.unique(chunks.flatMap((chunk) => chunk.artifactRefs));
      const failed = chunks.some((chunk) => chunk.status === "failed");
      const degraded = chunks.some((chunk) => chunk.status === "degraded") ||
        warnings.includes(SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED);
      const hasCases = testCaseRefs.length > 0;
      const hasSuccessfulChunk = chunks.some((chunk) => chunk.status === "succeeded");
      const status: AiCoverageMapEntry["status"] = failed
        ? hasCases ? "weakly_covered" : "not_covered"
        : degraded
          ? "degraded"
          : hasCases
            ? "covered"
            : hasSuccessfulChunk
              ? "weakly_covered"
              : "not_covered";

      return {
        sourceId,
        status,
        artifactRefs: this.unique([...testCaseRefs, ...chunkRefs]),
        warnings,
      };
    });
  }

  private unique<T>(values: Iterable<T>): readonly T[] {
    return [...new Set(values)];
  }

  private parseAndValidate(
    output: unknown,
    context: SourceContext,
    coveragePlan: TestCasesCoveragePlan | null = null,
  ): TestCasesArtifact {
    const normalizedOutput = this.normalizeTestCasesOutput(output, context, coveragePlan);
    const parsed = testCasesArtifactSchema.safeParse(normalizedOutput);

    if (!parsed.success) {
      throw new AiOutputError(
        "AI_TEST_CASES_SCHEMA_INVALID",
        "AI test cases output did not match the contract",
        {
          issues: parsed.error.issues
            .slice(0, 6)
            .map((issue) => `${issue.path.join(".") || "<root>"}:${issue.message}`)
            .join(" | ")
            .slice(0, 1_000),
        },
      );
    }

    return this.semanticValidator.validate(parsed.data, context);
  }

  private normalizeTestCasesOutput(
    output: unknown,
    context: SourceContext,
    coveragePlan: TestCasesCoveragePlan | null,
  ): unknown {
    const root = this.asRecord(output);
    if (!root) {
      if (!Array.isArray(output)) return output;
      const cases = output
        .map((item, index) => this.normalizeTestCase(item, index, coveragePlan))
        .filter((item): item is NonNullable<typeof item> => item !== null);
      return { cases };
    }

    const rawCases = Array.isArray(root.cases)
      ? root.cases
      : Array.isArray(root.testCases)
        ? root.testCases
        : Array.isArray(root.items)
          ? root.items
          : null;
    if (!rawCases) return output;

    const cases = rawCases
      .map((item, index) => this.normalizeTestCase(item, index, coveragePlan))
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return { cases };
  }

  private normalizeTestCase(
    value: unknown,
    index: number,
    coveragePlan: TestCasesCoveragePlan | null,
  ): Record<string, unknown> | null {
    const record = this.asRecord(value);
    if (!record) return null;

    const traceRecord = this.asRecord(record.trace);
    const coverageItemIds = this.normalizeStringArray(
      traceRecord?.coverageItemIds ?? record.coverageItemIds ?? record.coverageItems,
    ).map((item) => item.slice(0, 200)).slice(0, 20);
    const linkedCoverageItems = this.linkedCoverageItems(coveragePlan, coverageItemIds);
    const primaryCoverageItem = linkedCoverageItems[0] ?? null;

    const title = this.firstString(record, ["title", "name", "scenario", "summary"]) ??
      primaryCoverageItem?.titleHint ??
      this.firstString(record, ["objective", "goal", "description"]);
    const objective = this.firstString(record, ["objective", "goal", "description", "summary"]) ??
      primaryCoverageItem?.humanScenario ??
      title;
    if (!title || !objective) return null;

    const steps = this.normalizeSteps(record.steps ?? record.actions ?? record.checks);
    if (steps.length === 0) return null;

    const sourceIds = this.normalizeStringArray(
      record.sourceIds ??
        record.sources ??
        traceRecord?.sourceIds ??
        linkedCoverageItems.flatMap((item) => item.sourceIds),
    );
    if (sourceIds.length === 0) {
      return null;
    }

    const normalizedSourceIds = sourceIds
      .map((sourceId) => sourceId.slice(0, 160))
      .filter(Boolean)
      .slice(0, 20);
    const evidenceIds = this.normalizeStringArray(
      traceRecord?.evidenceIds ?? record.evidenceIds ?? linkedCoverageItems.flatMap((item) => item.evidenceIds),
    ).map((item) => item.slice(0, 220)).slice(0, 30);
    const reviewRefs = this.normalizeStringArray(
      traceRecord?.reviewRefs ?? record.reviewRefs ?? linkedCoverageItems.flatMap((item) => item.reviewRefs),
    ).map((item) => item.slice(0, 200)).slice(0, 20);
    const qaFocusRefs = this.normalizeStringArray(
      traceRecord?.qaFocusRefs ?? record.qaFocusRefs ?? linkedCoverageItems.flatMap((item) => item.qaFocusRefs),
    ).map((item) => item.slice(0, 200)).slice(0, 20);
    const tmsKnowledgeExampleIds = this.normalizeStringArray(
      traceRecord?.tmsKnowledgeExampleIds ??
        record.tmsKnowledgeExampleIds ??
        linkedCoverageItems.flatMap((item) => item.tmsKnowledgeExampleIds),
    ).map((item) => item.slice(0, 200)).slice(0, 20);
    const preconditions = this.normalizeStringArray(
      record.preconditions ?? record.preConditions ?? record.setup ?? primaryCoverageItem?.preconditionHints ?? [],
    ).map((item) => item.slice(0, 1_500)).slice(0, 30);
    if (preconditions.length === 0) return null;

    return {
      id: this.normalizeTestCaseId(this.firstString(record, ["id", "caseId", "testCaseId"]), index),
      title: title.slice(0, 500),
      objective: objective.slice(0, 3_000),
      actor: (this.firstString(record, ["actor", "role", "userRole", "persona"]) ??
        primaryCoverageItem?.actorHint ??
        "QA-инженер").slice(0, 400),
      entryPoint: (this.firstString(record, ["entryPoint", "entrypoint", "surface", "screen", "page", "module"]) ??
        primaryCoverageItem?.entryPointHint ??
        "Точка входа указана в шагах тест-кейса").slice(0, 600),
      testData: this.normalizeStringArray(
        record.testData ?? record.data ?? record.fixtures ?? primaryCoverageItem?.preconditionHints ?? [],
      ).map((item) => item.slice(0, 1_000)).slice(0, 20),
      preconditions,
      steps,
      coverageReason: (this.firstString(record, ["coverageReason", "reasonToTest", "riskCovered", "businessReason"]) ??
        primaryCoverageItem?.coverageReason ??
        objective).slice(0, 2_000),
      priority: this.normalizePriority(record.priority ?? primaryCoverageItem?.priority),
      testType: this.normalizeTestType(record.testType ?? record.type ?? record.kind ?? primaryCoverageItem?.recommendedTestType),
      customFields: this.normalizeCustomFields(record.customFields, primaryCoverageItem),
      sourceIds: normalizedSourceIds,
      trace: {
        sourceIds: this.normalizeStringArray(traceRecord?.sourceIds ?? normalizedSourceIds).slice(0, 20),
        evidenceIds,
        reviewRefs,
        qaFocusRefs,
        coverageItemIds,
        tmsKnowledgeExampleIds,
      },
    };
  }

  private linkedCoverageItems(
    coveragePlan: TestCasesCoveragePlan | null,
    coverageItemIds: readonly string[],
  ): readonly TestCasesCoveragePlan["coverageItems"][number][] {
    if (!coveragePlan || coverageItemIds.length === 0) return [];
    const requested = new Set(coverageItemIds);
    return coveragePlan.coverageItems.filter((item) => requested.has(item.id));
  }

  private normalizeCustomFields(
    value: unknown,
    coverageItem: TestCasesCoveragePlan["coverageItems"][number] | null,
  ): GeneratedTestCaseCustomFields {
    const record = this.asRecord(value) ?? {};
    return {
      productGroup: this.firstString(record, ["productGroup", "product_group", "group", "productGroupName"]) ?? coverageItem?.productGroupHint ?? null,
      product: this.firstString(record, ["product", "functionality", "feature", "productName"]) ?? coverageItem?.productHint ?? null,
      regression: this.normalizeNullableBoolean(record.regression ?? record.isRegression ?? coverageItem?.regressionCandidate),
    };
  }

  private normalizeNullableBoolean(value: unknown): boolean | null {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    if (typeof value !== "string") return null;
    const normalized = value.trim().toLowerCase();
    if (["true", "yes", "1", "да", "истина"].includes(normalized)) return true;
    if (["false", "no", "0", "нет", "ложь"].includes(normalized)) return false;
    return null;
  }

  private normalizeSteps(value: unknown): readonly Record<string, string>[] {
    if (typeof value === "string") {
      return value
        .split(/\n+/)
        .map((item) => item.replace(/^\s*[-*\d.)]+\s*/, "").trim())
        .filter(Boolean)
        .slice(0, 60)
        .map((item) => ({
          action: item.slice(0, 2_000),
          expectedResult: "Результат шага соответствует ожидаемому поведению, описанному в источниках.".slice(0, 2_000),
        }));
    }

    if (!Array.isArray(value)) return [];

    return value.flatMap((step): readonly Record<string, string>[] => {
      if (typeof step === "string") {
        const action = step.trim();
        return action
          ? [{ action: action.slice(0, 2_000), expectedResult: "Шаг выполнен, система показывает проверяемый результат из источников." }]
          : [];
      }

      const record = this.asRecord(step);
      if (!record) return [];

      const action = this.firstString(record, [
        "action",
        "step",
        "description",
        "input",
        "userAction",
        "operation",
      ]);
      const expectedResult = this.firstString(record, [
        "expectedResult",
        "expected_result",
        "expectation",
        "expected",
        "result",
        "assertion",
      ]);
      if (!action || !expectedResult) return [];

      return [{
        action: action.slice(0, 2_000),
        expectedResult: expectedResult.slice(0, 2_000),
      }];
    }).slice(0, 60);
  }

  private normalizeStringArray(value: unknown): readonly string[] {
    if (typeof value === "string") {
      return value
        .split(/[\n,;]+/)
        .map((item) => item.trim())
        .filter(Boolean);
    }

    if (!Array.isArray(value)) return [];

    return value
      .flatMap((item) => typeof item === "string" || typeof item === "number"
        ? [String(item).trim()]
        : [])
      .filter(Boolean);
  }

  private normalizePriority(value: unknown): "low" | "medium" | "high" | "critical" {
    const text = String(value ?? "").toLowerCase();
    if (/critical|blocker|критич/.test(text)) return "critical";
    if (/high|major|высок/.test(text)) return "high";
    if (/low|minor|низк/.test(text)) return "low";
    return "medium";
  }

  private normalizeTestType(value: unknown): "functional" | "negative" | "integration" | "regression" | "boundary" {
    const text = String(value ?? "").toLowerCase();
    if (/negative|error|ошиб|негатив/.test(text)) return "negative";
    if (/integration|интеграц|api/.test(text)) return "integration";
    if (/regression|регресс/.test(text)) return "regression";
    if (/boundary|limit|edge|гранич/.test(text)) return "boundary";
    return "functional";
  }

  private normalizeTestCaseId(value: string | null, index: number): string {
    const normalized = value?.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "-") ?? "";
    if (/^TC-[A-Z0-9][A-Z0-9-]{1,80}$/.test(normalized)) {
      return normalized;
    }

    return `TC-${String(index + 1).padStart(3, "0")}`;
  }

  private firstString(
    record: Readonly<Record<string, unknown>>,
    keys: readonly string[],
  ): string | null {
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) {
        return value.trim();
      }
      if (typeof value === "number" || typeof value === "boolean") {
        return String(value);
      }
    }

    return null;
  }

  private asRecord(value: unknown): Record<string, unknown> | null {
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  }

  private shouldRetryUnknownSource(error: unknown): boolean {
    return (
      error instanceof AiOutputError &&
      error.code === "AI_OUTPUT_UNKNOWN_SOURCE"
    );
  }

  private shouldRetryLowSpecificity(error: unknown): boolean {
    return (
      error instanceof AiOutputError &&
      error.code === "AI_TEST_CASES_LOW_SPECIFICITY"
    );
  }
}
