import { Injectable, Optional } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type {
  AiChunkCheckpointEntry,
  AiChunkManifestEntry,
  AiChunkOrchestrationInput,
  AiChunkOrchestrationResult,
} from "../../types/ai-orchestration/ai-orchestration.types";
import type { AiModelPoolEntry } from "../../types/ai-model-selection/ai-model-selection.types";
import { AiCompletionTargetResolverService } from "../ai-completion-target-resolver/ai-completion-target-resolver.service";
import { isAiProviderQuotaExhausted, shouldStopAiFallback } from "../ai-provider-error-policy/ai-provider-error-policy";
import { AnalysisProblemRegistryService } from "../../../diagnostics/services/analysis-problem-registry/analysis-problem-registry.service";

type ErrorWithMetadata = Readonly<{
  code?: string;
  message?: string;
  metadata?: Readonly<Record<string, string | number | boolean | null>>;
}>;

type EffectiveOrchestrationPolicy = Readonly<{
  mode: "standard" | "chunked_medium" | "large_epic";
  maxParallelChunks: number;
  maxParallelChunksPerModel: number;
  maxChunkAttempts: number;
  checkpointingEnabled: boolean;
  disableFallbackOnRateLimit: boolean;
  pauseOnProviderQuotaExhaustion: boolean;
}>;

@Injectable()
export class AiChunkOrchestratorService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly targetResolver: AiCompletionTargetResolverService,
    private readonly logger: StructuredLoggerService,
    @Optional()
    private readonly problems?: AnalysisProblemRegistryService,
  ) {}

  async execute<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
  ): Promise<AiChunkOrchestrationResult<TResult>> {
    const pool = this.targetResolver.resolveExecutionPool(
      input.role,
      input.modelSelection,
    );
    const poolCandidates = [...pool.primary, ...pool.backups];
    const candidates = this.resolveCandidates(input, poolCandidates);

    if (candidates.length === 0) {
      throw new Error(
        `AI chunk orchestration resolved empty execution pool for ${input.streamKind}`,
      );
    }

    const policy = this.resolveEffectivePolicy(input);
    const restored = await this.restoreCompletedChunks(input, policy);
    const pending = input.chunks
      .map((chunk, index) => ({ chunk, index }))
      .filter(({ index }) => !restored.results.has(index));
    const modelPressure = new Map<string, number>();
    let haltedByBackpressure: ErrorWithMetadata | null = null;
    let executedChunks = 0;
    const results = new Array<TResult | null>(input.chunks.length).fill(null);
    const manifest = new Array<AiChunkManifestEntry | null>(input.chunks.length).fill(null);

    for (const [index, checkpoint] of restored.results) {
      results[index] = checkpoint.result;
      manifest[index] = checkpoint.manifest;
    }

    this.logger.info("AI chunk orchestration execution policy resolved", {
      operation: "ai_chunk_orchestration_policy",
      streamKind: input.streamKind,
      role: input.role,
      mode: policy.mode,
      chunksTotal: input.chunks.length,
      chunksRestored: restored.results.size,
      chunksPending: pending.length,
      maxParallelChunks: policy.maxParallelChunks,
      maxParallelChunksPerModel: policy.maxParallelChunksPerModel,
      maxChunkAttempts: policy.maxChunkAttempts,
      candidatesTotal: poolCandidates.length,
      candidatesUsed: candidates.length,
      candidatesStructuredOnly: candidates.length < poolCandidates.length,
      checkpointingEnabled: policy.checkpointingEnabled,
      disableFallbackOnRateLimit: policy.disableFallbackOnRateLimit,
      pauseOnProviderQuotaExhaustion: policy.pauseOnProviderQuotaExhaustion,
    });

    const workers = Array.from(
      { length: Math.min(policy.maxParallelChunks, pending.length) },
      async () => {
        while (pending.length > 0) {
          if (haltedByBackpressure) return;
          const next = pending.shift();
          if (!next) return;
          const chunkResult = await this.executeChunk(
            input,
            next.chunk,
            next.index,
            candidates,
            policy,
            modelPressure,
            () => haltedByBackpressure,
            (error) => {
              haltedByBackpressure = error;
            },
          );
          if (chunkResult.executed) {
            executedChunks += 1;
          }
          results[next.index] = chunkResult.result;
          manifest[next.index] = chunkResult.manifest;
        }
      },
    );

    await Promise.all(workers);

    const completedManifest = manifest.map((entry, index) =>
      entry ?? this.skippedManifest(input, input.chunks[index] as TChunk, index, haltedByBackpressure),
    );

    const failed = completedManifest.filter(
      (entry): entry is AiChunkManifestEntry => entry?.status === "failed",
    );
    if (failed.length > 0) {
      this.logger.warn("AI chunk orchestration completed with failed chunks", {
        operation: "ai_chunk_orchestration",
        streamKind: input.streamKind,
        role: input.role,
        failedChunkIds: failed.map((entry) => entry.chunkId),
      });
    }

    const haltedByProviderQuota = Boolean(
      haltedByBackpressure && isAiProviderQuotaExhausted(haltedByBackpressure),
    );

    if (haltedByProviderQuota && policy.pauseOnProviderQuotaExhaustion) {
      throw this.largeEpicQuotaPauseError(
        input,
        haltedByBackpressure,
        completedManifest.filter((entry): entry is AiChunkManifestEntry => entry !== null),
        restored.results.size,
        executedChunks,
      );
    }

    return {
      results: results.filter((result): result is TResult => result !== null),
      manifest: completedManifest.filter((entry): entry is AiChunkManifestEntry => entry !== null),
      restoredChunks: restored.results.size,
      executedChunks,
      haltedByProviderQuota,
    };
  }


  private resolveCandidates<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    candidates: readonly AiModelPoolEntry[],
  ): readonly AiModelPoolEntry[] {
    if (!this.requiresStructuredOutputCandidate(input)) {
      return candidates;
    }

    const structured = candidates.filter((candidate) => candidate.canStructuredOutput);
    return structured.length > 0 ? structured : candidates;
  }

  private requiresStructuredOutputCandidate<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
  ): boolean {
    return input.role === "test_cases" ||
      input.role === "requirements_review" ||
      input.schemaName === "test_cases" ||
      input.schemaName === "requirements_review" ||
      input.schemaName === "requirements_review_chunk";
  }

  private async executeChunk<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    chunk: TChunk,
    index: number,
    candidates: readonly Readonly<{ model: string }>[],
    policy: EffectiveOrchestrationPolicy,
    modelPressure: Map<string, number>,
    getHaltedByBackpressure: () => ErrorWithMetadata | null,
    setHaltedByBackpressure: (error: ErrorWithMetadata) => void,
  ): Promise<Readonly<{ result: TResult | null; manifest: AiChunkManifestEntry; executed: boolean }>> {
    const chunkId = `${input.streamKind}-chunk-${index + 1}`;
    const description = input.describeChunk(chunk, index);
    const haltedBeforeStart = getHaltedByBackpressure();
    if (haltedBeforeStart) {
      return {
        result: null,
        manifest: this.skippedManifest(input, chunk, index, haltedBeforeStart),
        executed: false,
      };
    }
    const attempts: Array<AiChunkManifestEntry["attempts"][number]> = [];
    const primaryIndex = index % candidates.length;
    const primaryCandidate = candidates[primaryIndex];
    const orderedCandidates = (primaryCandidate
      ? [
          primaryCandidate,
          ...candidates.filter((_, candidateIndex) => candidateIndex !== primaryIndex),
        ]
      : candidates).slice(0, policy.maxChunkAttempts);

    for (const candidate of orderedCandidates) {
      await this.acquireModelSlot(candidate.model, modelPressure, policy);
      try {
        const result = await input.operation({
          chunk,
          chunkId,
          attemptModel: candidate.model,
        });
        const artifactRefs = input.artifactRefs?.(result, index) ?? [chunkId];
        const chunkStatus = this.isDegradedChunk(description) ? "degraded" : "succeeded";
        const manifest: AiChunkManifestEntry = {
          chunkId,
          streamKind: input.streamKind,
          ...description,
          modelAssigned: candidate.model,
          attempts: [
            ...attempts,
            {
              model: candidate.model,
              status: "succeeded",
              failureCode: null,
              httpStatus: null,
              message: null,
            },
          ],
          status: chunkStatus,
          artifactRefs,
        };
        await this.saveCompletedChunk(input, policy, chunk, index, result, manifest);
        return {
          result,
          manifest,
          executed: true,
        };
      } catch (error) {
        const failure = this.failureAttempt(candidate.model, error);
        attempts.push(failure);
        this.recordRequirementsReviewContextProblem(input, candidate.model, chunkId, error);
        if (shouldStopAiFallback(error)) {
          setHaltedByBackpressure(this.asErrorWithMetadata(error));
        }
        this.logger.warn("AI chunk worker failed", {
          operation: "ai_chunk_worker",
          streamKind: input.streamKind,
          role: input.role,
          chunkId,
          model: candidate.model,
          failureCode: failure.failureCode,
          httpStatus: failure.httpStatus,
          message: failure.message,
        });

        if (!this.shouldTryNextModel(error, policy, input.role)) {
          break;
        }
      } finally {
        this.releaseModelSlot(candidate.model, modelPressure);
      }
    }

    return {
      result: null,
      manifest: {
        chunkId,
        streamKind: input.streamKind,
        ...description,
        modelAssigned: attempts[0]?.model ?? null,
        attempts,
        status: "failed",
        artifactRefs: [],
      },
      executed: attempts.length > 0,
    };
  }

  private skippedManifest<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    chunk: TChunk,
    index: number,
    reason: ErrorWithMetadata | null,
  ): AiChunkManifestEntry {
    const description = input.describeChunk(chunk, index);
    const failureCode = reason?.code ?? "AI_CHUNK_NOT_EXECUTED";
    const warnings = this.unique([
      ...description.warnings,
      failureCode,
      ...this.backpressureWarnings(reason),
    ]);

    return {
      chunkId: `${input.streamKind}-chunk-${index + 1}`,
      streamKind: input.streamKind,
      ...description,
      modelAssigned: null,
      attempts: [],
      status: "failed",
      artifactRefs: [],
      warnings,
    };
  }


  private backpressureWarnings(reason: ErrorWithMetadata | null): readonly string[] {
    const kind = reason?.metadata?.providerBackpressureKind;
    if (kind === "quota_exhausted") return ["AI_PROVIDER_QUOTA_EXHAUSTED"];
    if (kind === "transport_unavailable") return ["AI_PROVIDER_TRANSPORT_UNAVAILABLE"];
    if (kind === "rate_limited") return ["AI_PROVIDER_RATE_LIMITED"];
    return [];
  }

  private resolveEffectivePolicy<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
  ): EffectiveOrchestrationPolicy {
    const configured = input.executionPolicy;
    const stagedActive = configured?.enabled === true && configured.mode !== "standard";
    const fallbackMaxParallelChunks = Math.max(
      1,
      this.config.ai.orchestration.maxParallelChunks,
    );
    const fallbackPerModel = Math.max(
      1,
      this.config.ai.orchestration.maxParallelChunksPerModel,
    );
    const maxParallelChunks = stagedActive
      ? Math.max(1, configured.globalConcurrency)
      : fallbackMaxParallelChunks;
    const maxParallelChunksPerModel = stagedActive
      ? Math.max(1, configured.perModelConcurrency)
      : fallbackPerModel;
    const maxChunkAttempts = stagedActive
      ? Math.max(1, configured.maxChunkAttempts)
      : this.standardMaxChunkAttempts(input.role);

    return {
      mode: stagedActive ? configured.mode : "standard",
      maxParallelChunks,
      maxParallelChunksPerModel,
      maxChunkAttempts,
      checkpointingEnabled: Boolean(stagedActive && configured.checkpointingEnabled && input.checkpoints),
      disableFallbackOnRateLimit: Boolean(stagedActive && configured.disableFallbackOnRateLimit),
      pauseOnProviderQuotaExhaustion: Boolean(
        stagedActive && configured.pauseOnProviderQuotaExhaustion,
      ),
    };
  }


  private standardMaxChunkAttempts(role: string): number {
    if (role === "test_cases") return 3;
    if (role === "requirements_review") return 3;
    return 2;
  }

  private async restoreCompletedChunks<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    policy: EffectiveOrchestrationPolicy,
  ): Promise<Readonly<{ results: ReadonlyMap<number, AiChunkCheckpointEntry<TResult>> }>> {
    if (!policy.checkpointingEnabled || !input.checkpoints) {
      return { results: new Map() };
    }

    const checkpoints = await input.checkpoints.loadCompleted();
    const byIndex = new Map<number, AiChunkCheckpointEntry<TResult>>();
    const indexByChunkId = new Map<string, Readonly<{ index: number; fingerprint: string }>>(
      input.chunks.map((chunk, index) => [
        `${input.streamKind}-chunk-${index + 1}`,
        { index, fingerprint: this.fingerprintChunk(input, chunk, index) },
      ] as const),
    );

    for (const checkpoint of checkpoints) {
      const expected = indexByChunkId.get(checkpoint.chunkId);
      if (!expected) continue;
      if (checkpoint.fingerprint !== expected.fingerprint) continue;
      if (checkpoint.manifest.status !== "succeeded" && checkpoint.manifest.status !== "degraded") {
        continue;
      }
      byIndex.set(expected.index, checkpoint);
    }

    if (byIndex.size > 0) {
      this.logger.info("AI chunk orchestration restored completed chunk checkpoints", {
        operation: "ai_chunk_checkpoint_restore",
        streamKind: input.streamKind,
        restoredChunks: byIndex.size,
        checkpointedChunkIds: [...byIndex.values()].map((checkpoint) => checkpoint.chunkId),
      });
    }

    return { results: byIndex };
  }

  private async saveCompletedChunk<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    policy: EffectiveOrchestrationPolicy,
    chunk: TChunk,
    index: number,
    result: TResult,
    manifest: AiChunkManifestEntry,
  ): Promise<void> {
    if (!policy.checkpointingEnabled || !input.checkpoints) return;

    await input.checkpoints.saveCompleted({
      chunkId: manifest.chunkId,
      fingerprint: this.fingerprintChunk(input, chunk, index),
      manifest,
      result,
      savedAt: new Date().toISOString(),
    });
  }

  private fingerprintChunk<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    chunk: TChunk,
    index: number,
  ): string {
    if (input.chunkFingerprint) {
      return input.chunkFingerprint(chunk, index);
    }

    const description = input.describeChunk(chunk, index);
    return JSON.stringify({
      streamKind: input.streamKind,
      index,
      sourceIds: description.sourceIds,
      evidenceSegmentIds: description.evidenceSegmentIds,
      aiContextChars: description.aiContextChars,
      wasTruncated: description.wasTruncated,
    });
  }

  private largeEpicQuotaPauseError<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    reason: ErrorWithMetadata | null,
    manifest: readonly AiChunkManifestEntry[],
    restoredChunks: number,
    executedChunks: number,
  ): ExternalSourceError {
    const completedChunks = manifest.filter(
      (entry) => entry.status === "succeeded" || entry.status === "degraded",
    ).length;
    const failedChunks = manifest.filter((entry) => entry.status === "failed").length;
    const status = Number(reason?.metadata?.status);

    return new ExternalSourceError(
      "AI_PROVIDER_QUOTA_EXHAUSTED",
      "AI provider quota is exhausted; Large Epic chunk checkpoints were saved and the job can resume after provider cooldown.",
      {
        status: Number.isInteger(status) ? status : 429,
        providerBackpressureKind: "quota_exhausted",
        largeEpicResumable: true,
        streamKind: input.streamKind,
        role: input.role,
        chunksTotal: input.chunks.length,
        chunksCompleted: completedChunks,
        chunksFailed: failedChunks,
        chunksRestored: restoredChunks,
        chunksExecutedThisAttempt: executedChunks,
      },
    );
  }

  private isDegradedChunk(
    description: Readonly<{ wasTruncated: boolean; warnings: readonly string[] }>,
  ): boolean {
    return description.wasTruncated ||
      description.warnings.includes("AI_OVERSIZED_SOURCE_DEGRADED");
  }

  private async acquireModelSlot(
    model: string,
    modelPressure: Map<string, number>,
    policy: EffectiveOrchestrationPolicy,
  ): Promise<void> {
    const limit = Math.max(1, policy.maxParallelChunksPerModel);

    while ((modelPressure.get(model) ?? 0) >= limit) {
      await this.sleep(25);
    }

    modelPressure.set(model, (modelPressure.get(model) ?? 0) + 1);
  }

  private releaseModelSlot(
    model: string,
    modelPressure: Map<string, number>,
  ): void {
    const next = Math.max(0, (modelPressure.get(model) ?? 0) - 1);
    if (next === 0) {
      modelPressure.delete(model);
      return;
    }

    modelPressure.set(model, next);
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  }

  private failureAttempt(
    model: string,
    error: unknown,
  ): AiChunkManifestEntry["attempts"][number] {
    const normalized = this.asErrorWithMetadata(error);
    const status = normalized.metadata?.status;
    return {
      model,
      status: "failed",
      failureCode: normalized.code ?? null,
      httpStatus: typeof status === "number" ? status : null,
      message: normalized.message ? this.safePreview(normalized.message) : null,
    };
  }

  private shouldTryNextModel(
    error: unknown,
    policy: EffectiveOrchestrationPolicy,
    role: string,
  ): boolean {
    const normalized = this.asErrorWithMetadata(error);
    const status = normalized.metadata?.status;

    if (this.isRequirementsReviewContractFailure(normalized, role)) {
      return false;
    }

    if (status === 400 || status === 404) {
      return false;
    }

    if (shouldStopAiFallback(error)) {
      return false;
    }

    if (policy.disableFallbackOnRateLimit && status === 429) {
      return false;
    }

    return (
      status === 408 ||
      status === 425 ||
      status === 429 ||
      (typeof status === "number" && status >= 500) ||
      normalized.code === "AI_COMPLETION_TIMEOUT" ||
      normalized.code === "AI_COMPLETION_FAILED" ||
      normalized.code === "AI_OUTPUT_INVALID_JSON" ||
      normalized.code === "AI_TEST_CASES_SCHEMA_INVALID" ||
      normalized.code === "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID"
    );
  }

  private isRequirementsReviewContractFailure(
    error: ErrorWithMetadata,
    role: string,
  ): boolean {
    return role === "requirements_review" &&
      (
        error.code === "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID" ||
        error.code === "AI_OUTPUT_UNKNOWN_EVIDENCE"
      );
  }

  private recordRequirementsReviewContextProblem<TChunk, TResult>(
    input: AiChunkOrchestrationInput<TChunk, TResult>,
    model: string,
    chunkId: string,
    error: unknown,
  ): void {
    if (!this.problems) return;

    const normalized = this.asErrorWithMetadata(error);
    if (
      input.role !== "requirements_review" ||
      normalized.code !== "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID"
    ) {
      return;
    }

    this.problems.recordRequirementsReviewContextProblem({
      schemaName: input.schemaName,
      streamKind: input.streamKind,
      role: input.role,
      model,
      code: normalized.code,
      message: normalized.message ?? "AI requirements review output did not match the contract",
      chunkId,
    });
  }

  private unique<T>(values: Iterable<T>): readonly T[] {
    return [...new Set(values)];
  }

  private asErrorWithMetadata(error: unknown): ErrorWithMetadata {
    if (error && typeof error === "object") {
      return error as ErrorWithMetadata;
    }

    return { message: String(error) };
  }

  private safePreview(message: string): string {
    return message.length > 240 ? `${message.slice(0, 237)}...` : message;
  }
}
