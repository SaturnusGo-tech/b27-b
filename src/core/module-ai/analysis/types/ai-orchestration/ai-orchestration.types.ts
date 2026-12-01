import type { AiFamilyRole } from "../ai-completions/ai-completions.types";

export type AiArtifactStreamKind =
  | "requirements_review"
  | "test_cases"
  | "qa_summary_wiki"
  | "business_documentation"
  | "final_artifact_review";

export type AiChunkManifestStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "degraded";

export type AiChunkManifestEntry = Readonly<{
  chunkId: string;
  streamKind: AiArtifactStreamKind;
  sourceIds: readonly string[];
  evidenceSegmentIds: readonly string[];
  aiContextChars: number;
  wasTruncated: boolean;
  modelAssigned: string | null;
  attempts: readonly Readonly<{
    model: string;
    status: "succeeded" | "failed";
    failureCode: string | null;
    httpStatus: number | null;
    message: string | null;
  }>[];
  status: AiChunkManifestStatus;
  artifactRefs: readonly string[];
  warnings: readonly string[];
}>;

export type AiCoverageStatus = "covered" | "weakly_covered" | "not_covered" | "degraded";

export type AiCoverageMapEntry = Readonly<{
  sourceId: string;
  status: AiCoverageStatus;
  artifactRefs: readonly string[];
  warnings: readonly string[];
}>;

export type AiArtifactSourceLedger = Readonly<{
  sourceCount: number;
  sourceIds: readonly string[];
  trackerTaskKeys: readonly string[];
  chunkIds: readonly string[];
  warnings: readonly Readonly<{
    code: string;
    sourceId: string | null;
  }>[];
  generatedAt: string;
}>;

export type AiLargeEpicExecutionPolicy = Readonly<{
  mode: "standard" | "chunked_medium" | "large_epic";
  enabled: boolean;
  sourceCount: number;
  sourceThreshold: number;
  streamThreshold: number;
  trigger: "source_count" | "context_chars" | "large_epic";
  globalConcurrency: number;
  perModelConcurrency: number;
  maxChunkAttempts: number;
  checkpointingEnabled: boolean;
  resumeFailedChunks: boolean;
  disableFallbackOnRateLimit: boolean;
  pauseOnProviderQuotaExhaustion: boolean;
}>;

export type AiChunkCheckpointEntry<TResult> = Readonly<{
  chunkId: string;
  fingerprint: string;
  manifest: AiChunkManifestEntry;
  result: TResult;
  savedAt: string;
}>;

export type AiChunkCheckpointStore<TResult> = Readonly<{
  loadCompleted: () => Promise<readonly AiChunkCheckpointEntry<TResult>[]>;
  saveCompleted: (entry: AiChunkCheckpointEntry<TResult>) => Promise<void>;
}>;

export type AiArtifactOrchestrationRuntime<TResult> = Readonly<{
  executionPolicy?: AiLargeEpicExecutionPolicy | null;
  checkpoints?: AiChunkCheckpointStore<TResult> | null;
}>;

export type AiChunkOperationInput<TChunk> = Readonly<{
  chunk: TChunk;
  chunkId: string;
  attemptModel: string;
}>;

export type AiChunkOrchestrationInput<TChunk, TResult> = Readonly<{
  streamKind: AiArtifactStreamKind;
  role: AiFamilyRole;
  schemaName: string;
  modelSelection: Readonly<{ mode: "internal" | "external"; modelId: string }>;
  chunks: readonly TChunk[];
  describeChunk: (chunk: TChunk, index: number) => Readonly<{
    sourceIds: readonly string[];
    evidenceSegmentIds: readonly string[];
    aiContextChars: number;
    wasTruncated: boolean;
    warnings: readonly string[];
  }>;
  operation: (input: AiChunkOperationInput<TChunk>) => Promise<TResult>;
  artifactRefs?: (result: TResult, index: number) => readonly string[];
  chunkFingerprint?: (chunk: TChunk, index: number) => string;
  executionPolicy?: AiLargeEpicExecutionPolicy | null;
  checkpoints?: AiChunkCheckpointStore<TResult> | null;
}>;

export type AiChunkOrchestrationResult<TResult> = Readonly<{
  results: readonly TResult[];
  manifest: readonly AiChunkManifestEntry[];
  restoredChunks: number;
  executedChunks: number;
  haltedByProviderQuota: boolean;
}>;
