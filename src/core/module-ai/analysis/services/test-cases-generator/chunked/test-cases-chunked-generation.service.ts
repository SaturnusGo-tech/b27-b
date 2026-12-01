import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";

import { TransientDependencyError } from "../../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED } from "../../../../context/constants/source-context/source-context.constants";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AiModelSelection } from "../../../types/ai-model-selection/ai-model-selection.types";
import type {
  AiArtifactOrchestrationRuntime,
  AiArtifactSourceLedger,
  AiChunkManifestEntry,
  AiCoverageMapEntry,
} from "../../../types/ai-orchestration/ai-orchestration.types";
import type { RequirementsReviewArtifact } from "../../../types/requirements-review/requirements-review.types";
import type {
  TestCasesArtifact,
  TestCasesGenerationBudget,
  TestCasesGenerationResult,
} from "../../../types/test-cases/test-cases.types";
import { TestCaseProductTitleNormalizerService } from "../../test-case-product-title-normalizer/test-case-product-title-normalizer.service";
import { AiChunkOrchestratorService } from "../../ai-chunk-orchestrator/ai-chunk-orchestrator.service";
import { TestCasesMergeService } from "../../test-cases-merge/test-cases-merge.service";
import { TestCasesSemanticValidatorService } from "../../test-cases-semantic-validator/test-cases-semantic-validator.service";
import { TestCasesContextChunkerService } from "../chunking/test-cases-context-chunker.service";
import { TestCasesReviewSlicerService } from "../review/test-cases-review-slicer.service";
import { TestCasesGenerationBudgetService } from "../budget/test-cases-generation-budget.service";

type GenerateSingleTestCases = (
  context: SourceContext,
  review: RequirementsReviewArtifact | null,
  chunkId?: string,
  assignedModel?: string,
  budget?: TestCasesGenerationBudget,
) => Promise<TestCasesGenerationResult>;

@Injectable()
export class TestCasesChunkedGenerationService {
  constructor(
    private readonly orchestrator: AiChunkOrchestratorService,
    private readonly chunker: TestCasesContextChunkerService,
    private readonly reviewSlicer: TestCasesReviewSlicerService,
    private readonly mergeService: TestCasesMergeService,
    private readonly titleNormalizer: TestCaseProductTitleNormalizerService,
    private readonly semanticValidator: TestCasesSemanticValidatorService,
    private readonly budgetService: TestCasesGenerationBudgetService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async generate(
    context: SourceContext,
    review: RequirementsReviewArtifact | null,
    modelSelection: AiModelSelection,
    generateSingle: GenerateSingleTestCases,
    orchestrationRuntime?: AiArtifactOrchestrationRuntime<TestCasesGenerationResult> | null,
  ): Promise<TestCasesGenerationResult | null> {
    const rawContexts = this.chunker.resolve(context);
    const selectGenerationContexts = this.budgetService.selectGenerationContexts?.bind(this.budgetService);
    const contexts = selectGenerationContexts
      ? selectGenerationContexts(rawContexts, context)
      : rawContexts;
    const globalBudget = this.budgetService.resolveGlobal(context, Math.max(1, contexts.length));

    if (contexts.length <= 1) {
      const safeguardedContext = contexts[0];
      if (!safeguardedContext || safeguardedContext === context) {
        return null;
      }

      this.logger.info("Test cases generation switched to safeguarded single chunk", {
        module: "core/module-ai/analysis",
        operation: "test_cases_safeguarded_single_chunk_generation",
        originalAiContextChars: context.aiContextText.length,
        safeguardedAiContextChars: safeguardedContext.aiContextText.length,
        trackerTasks: safeguardedContext.trackerTasks.length,
        documentationBindings: safeguardedContext.documentationBindings.length,
        evidenceSegments: safeguardedContext.evidenceSegments.length,
      });

      return generateSingle(
        safeguardedContext,
        this.reviewSlicer.slice(review, safeguardedContext),
        undefined,
        undefined,
        globalBudget,
      );
    }

    const results: TestCasesGenerationResult[] = [];

    this.logger.info("Test cases generation switched to chunked mode", {
      module: "core/module-ai/analysis",
      operation: "test_cases_chunked_generation",
      chunksCount: contexts.length,
      targetCasesCount: globalBudget.targetCount,
      minCasesCount: globalBudget.minCount,
      maxCasesCount: globalBudget.maxCount,
      publicationCap: globalBudget.publicationCap,
      chunkSourceCounts: contexts.map((chunkContext) => ({
        trackerTasks: chunkContext.trackerTasks.length,
        documentationBindings: chunkContext.documentationBindings.length,
        evidenceSegments: chunkContext.evidenceSegments.length,
        aiContextChars: chunkContext.aiContextText.length,
      })),
    });

    const orchestration = await this.orchestrator.execute({
      streamKind: "test_cases",
      role: "test_cases",
      schemaName: "test_cases",
      modelSelection,
      chunks: contexts,
      describeChunk: (chunkContext) => ({
        sourceIds: chunkContext.sourceIndex.usedSourceIds,
        evidenceSegmentIds: chunkContext.evidenceSegments.map((segment) => segment.evidenceId),
        aiContextChars: chunkContext.aiContextText.length,
        wasTruncated: chunkContext.warnings.some(
          (warning) => warning.code === "AI_CONTEXT_TRUNCATED",
        ),
        warnings: chunkContext.warnings.map((warning) => warning.code),
      }),
      operation: ({ chunk, chunkId, attemptModel }) => {
        const chunkNumber = this.parseChunkNumber(chunkId);
        const chunkBudget = this.budgetService.resolveChunk(
          globalBudget,
          chunkNumber ?? 1,
          chunk,
        );
        return generateSingle(
          chunk,
          this.reviewSlicer.slice(review, chunk),
          chunkId,
          attemptModel,
          chunkBudget,
        );
      },
      artifactRefs: (result, index) =>
        result.artifact.cases.length > 0
          ? result.artifact.cases.map((testCase) => testCase.id)
          : [`test-cases-chunk-${index + 1}`],
      chunkFingerprint: (chunk) => this.contextFingerprint(chunk),
      executionPolicy: orchestrationRuntime?.executionPolicy ?? null,
      checkpoints: orchestrationRuntime?.checkpoints ?? null,
    });
    results.push(...orchestration.results);

    return {
      artifact: this.mergeChunkArtifacts(
        results.map((result) => result.artifact),
        context,
        orchestration.manifest,
        globalBudget,
      ),
      aiOutboundAuditTrail: results.flatMap(
        (result) => result.aiOutboundAuditTrail,
      ),
    };
  }

  private mergeChunkArtifacts(
    artifacts: readonly TestCasesArtifact[],
    context: SourceContext,
    manifest: readonly AiChunkManifestEntry[],
    budget: TestCasesGenerationBudget,
  ): TestCasesArtifact {
    if (artifacts.length === 0) {
      const failedChunks = manifest.filter((entry) => entry.status === "failed");
      const failureCodes = this.unique(
        failedChunks.flatMap((entry) =>
          entry.attempts
            .map((attempt) => attempt.failureCode)
            .filter((code): code is string => Boolean(code)),
        ),
      );
      const failedModels = this.unique(
        failedChunks.flatMap((entry) =>
          entry.attempts.map((attempt) => attempt.model),
        ),
      );
      this.logger.warn("Test cases chunking produced no successful artifacts", {
        module: "core/module-ai/analysis",
        operation: "test_cases_chunked_generation_empty_artifact",
        chunksCount: manifest.length,
        failedChunks: failedChunks.length,
        failureCodes,
        failedModels,
      });

      if (failureCodes.includes("AI_PROVIDER_TRANSPORT_UNAVAILABLE")) {
        const retryAfterMs = 10_000;
        throw new TransientDependencyError(
          "AI_PROVIDER_TRANSPORT_UNAVAILABLE",
          "AI provider became unavailable while generating test cases; Sova will wait before retrying artifact generation",
          {
            streamKind: "test_cases",
            chunksCount: manifest.length,
            failedChunks: failedChunks.length,
            failureCodes: failureCodes.join(","),
            failedModels: failedModels.join(","),
            providerBackpressureKind: "transport_unavailable",
            providerReadinessWait: true,
            analysisRetryAction: "defer",
            retryAfterMs,
            providerBackpressureBlockedUntil: new Date(Date.now() + retryAfterMs).toISOString(),
          },
        );
      }

      throw new TransientDependencyError(
        "AI_TEST_CASES_CHUNKED_GENERATION_FAILED",
        "AI test cases generation failed: no chunk produced a usable test case artifact",
        {
          streamKind: "test_cases",
          chunksCount: manifest.length,
          failedChunks: failedChunks.length,
          failureCodes: failureCodes.join(","),
          failedModels: failedModels.join(","),
        },
      );
    }

    const merged = this.mergeService.mergeMany(artifacts);
    const normalized = this.titleNormalizer.normalize(merged, context);
    const validated = this.semanticValidator.validate(normalized, context);
    const compacted = this.budgetService.compact(validated, context, budget);
    return this.withCoverageMetadata(compacted, context, manifest);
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

  private parseChunkNumber(chunkId: string | undefined): number | null {
    if (!chunkId) return null;

    const match = /chunk-(\d+)$/.exec(chunkId);
    return match ? Number.parseInt(match[1] ?? "1", 10) : null;
  }

  private unique<T>(values: Iterable<T>): readonly T[] {
    return [...new Set(values)];
  }

  private contextFingerprint(context: SourceContext): string {
    return createHash("sha256")
      .update(JSON.stringify({
        streamKind: "test_cases",
        sourceIds: context.sourceIndex.usedSourceIds,
        evidenceIds: context.evidenceSegments.map((segment) => segment.evidenceId),
        trackerTaskSourceIds: context.trackerTasks.map((task) => task.sourceId),
        documentationSourceIds: context.documentationBindings.map(
          (binding) => binding.documentation.sourceId,
        ),
        aiContextText: context.aiContextText,
      }))
      .digest("hex");
  }
}
