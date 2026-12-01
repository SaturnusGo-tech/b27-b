import {
  AI_APPROVED_EXTERNAL_MODEL_IDS,
  AI_CHAT_COMPLETION_ENDPOINTS,
  AI_MODEL_CAPABILITIES,
} from "../src/core/module-ai/analysis/constants/ai-completions/ai-completions.constants";
import {
  AI_EXTERNAL_AUTO_MODEL_ID,
  AI_SELECTABLE_EXTERNAL_MODEL_IDS,
} from "../src/core/module-ai/analysis/constants/ai-model-selection/ai-model-selection.constants";
import { buildAiCompletionRequestBody } from "../src/core/module-ai/analysis/services/ai-chat-completion-request-builder/ai-completion-request-body.factory";
import { AiModelPoolService } from "../src/core/module-ai/analysis/services/ai-model-pool/ai-model-pool.service";
import { AiChunkOrchestratorService } from "../src/core/module-ai/analysis/services/ai-chunk-orchestrator/ai-chunk-orchestrator.service";
import { AiModelSelectionService } from "../src/core/module-ai/analysis/services/ai-model-selection/ai-model-selection.service";
import { AnalysisJobRetryPolicyService } from "../src/core/module-ai/execution/services/analysis-job-retry-policy/analysis-job-retry-policy.service";
import { AnalysisPipelineDraftOutputNodesService } from "../src/core/module-ai/sessions/services/analysis-pipeline-draft/output-nodes/analysis-pipeline-draft-output-nodes.service";
import { AiProviderBackpressureService } from "../src/core/module-ai/diagnostics/services/ai-provider-backpressure/ai-provider-backpressure.service";
import type {
  AiFamilyRole,
  AiModelTarget,
} from "../src/core/module-ai/analysis/types/ai-completions/ai-completions.types";
import type { AiChunkManifestEntry } from "../src/core/module-ai/analysis/types/ai-orchestration/ai-orchestration.types";
import type { AiModelHealthcheckStatus } from "../src/core/module-ai/diagnostics/types/analysis-problem.types";
import { AnalysisMode } from "../src/core/module-ai/sessions/types/analysis-mode/analysis-mode";
import { AiOutputError } from "../src/shared/errors/exceptions/ai-output/ai-output.error";
import { ExternalSourceError } from "../src/shared/errors/exceptions/external-source/external-source.error";
import { TransientDependencyError } from "../src/shared/errors/exceptions/transient-dependency/transient-dependency.error";
import type {
  AnalysisPipelineDraftEdge,
  AnalysisPipelineDraftNode,
} from "../src/core/module-ai/sessions/types/analysis-pipeline-draft/analysis-pipeline-draft.types";

const approvedExternalModels = [
  "gpt-5.5",
  "claude-sonnet-4-6",
  "claude-opus-4-7",
  "claude-opus-4-6",
  "gpt-5.2",
  "gpt-5.4",
] as const;

function target(model: (typeof approvedExternalModels)[number], role: AiFamilyRole): AiModelTarget {
  const capabilities = AI_MODEL_CAPABILITIES[model];
  const endpoint = AI_CHAT_COMPLETION_ENDPOINTS[model];
  if (!capabilities || !endpoint) {
    throw new Error(`missing model capabilities or endpoint for ${model}`);
  }

  return {
    provider: "external",
    role,
    model,
    canonicalModel: model,
    endpoint,
    endpointKind: capabilities.endpointKind,
    vendor: capabilities.vendor,
    contextLength: capabilities.contextLength,
    maxOutputTokens: capabilities.maxOutputTokens,
    canStructuredOutput: capabilities.structuredOutputMode === "json_schema",
    canReasoningParam:
      capabilities.supportedRequestParams.includes("reasoning") ||
      capabilities.supportedRequestParams.includes("reasoning_effort"),
    structuredOutputMode: capabilities.structuredOutputMode,
    runtimePolicy: {
      temperature: capabilities.defaultTemperature,
      reasoningEffort: capabilities.defaultReasoningEffort,
      requestTimeoutMs: 30_000,
    },
    supportedRequestParams: capabilities.supportedRequestParams,
  };
}

function request() {
  return {
    schemaName: "requirements_review",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: { ok: { type: "boolean" } },
      required: ["ok"],
    },
    prompt: "Return JSON.",
  } as const;
}

function fakeConfig() {
  return {
    ai: {
      provider: "external",
      externalReviewModelIds: [...approvedExternalModels],
      externalTestCasesModelIds: [...approvedExternalModels],
      externalSovereignModelIds: [...approvedExternalModels],
      externalQaSummaryModelIds: [...approvedExternalModels],
      externalBusinessDocumentationModelIds: [...approvedExternalModels],
      externalFinalReviewModelIds: ["gpt-5.5", "claude-opus-4-7"],
      externalAcceptanceModelIds: ["gpt-5.5", "claude-opus-4-7"],
      externalAcceptanceModelId: "gpt-5.5",
      internalReviewModelIds: ["glm-4-7"],
      internalTestCasesModelIds: ["glm-4-7"],
      internalSovereignModelIds: ["glm-4-7"],
      internalCoderModelId: "glm-4-7",
      internalFallbackModelId: "glm-4-7",
      internalModelId: "glm-4-7",
      orchestration: {
        enabled: true,
        maxParallelChunks: 4,
        maxParallelChunksPerModel: 1,
        finalReviewEnabled: true,
        requireHealthyPrimaryModels: true,
      },
      largeEpic: {
        enabled: true,
        sourceThreshold: 80,
        globalConcurrency: 2,
        perModelConcurrency: 1,
        disableParallelArtifactStreams: true,
        enableCheckpoints: true,
        resumeFailedChunks: true,
        testCasesAfterReview: true,
        docsAfterTestCases: true,
        artifactCooldownMs: 0,
        maxChunkAttempts: 2,
        disableFallbackOnRateLimit: true,
        pauseOnProviderQuotaExhaustion: true,
        quotaResumeMaxAttempts: 12,
      },
      backpressure: {
        enabled: true,
        rateLimitCooldownMs: 60_000,
        quotaExhaustedCooldownMs: 3_600_000,
        transportFailureCooldownMs: 180_000,
      },
    },
    analysisExecution: {
      retryBaseDelayMs: 2_000,
    },
    openAiLimits: { maxOutputTokens: 128_000 },
  } as const;
}

describe("AI orchestration registry", () => {
  it("keeps exactly the approved active external models selectable", () => {
    expect(AI_APPROVED_EXTERNAL_MODEL_IDS).toEqual([...approvedExternalModels]);
    expect(
      AI_SELECTABLE_EXTERNAL_MODEL_IDS.filter(
        (modelId) => modelId !== AI_EXTERNAL_AUTO_MODEL_ID,
      ),
    ).toEqual([...approvedExternalModels]);

    const activeExternalCapabilityIds = Object.entries(AI_MODEL_CAPABILITIES)
      .filter(([, capabilities]) => capabilities.providerScope === "external")
      .map(([model]) => model);
    expect(activeExternalCapabilityIds.sort()).toEqual([...approvedExternalModels].sort());
  });

  it("routes GPT through the OpenRouter chat API", () => {
    const body = buildAiCompletionRequestBody({
      request: request(),
      target: target("gpt-5.5", "requirements_review"),
      maxOutputTokensLimit: 128_000,
    }) as Record<string, unknown>;

    expect(AI_CHAT_COMPLETION_ENDPOINTS["gpt-5.5"]).toBe("/chat/completions");
    expect(body.model).toBe("openai/gpt-5.5");
    expect(body).toHaveProperty("max_tokens", 64_000);
    expect(body).toHaveProperty("reasoning.effort", "high");
    expect(body).toHaveProperty("response_format");
    expect(body).not.toHaveProperty("max_completion_tokens");
  });

  it("routes Claude through the same OpenRouter chat API", () => {
    const body = buildAiCompletionRequestBody({
      request: request(),
      target: target("claude-opus-4-7", "requirements_review"),
      maxOutputTokensLimit: 128_000,
    }) as Record<string, unknown>;

    expect(AI_CHAT_COMPLETION_ENDPOINTS["claude-opus-4-7"]).toBe("/chat/completions");
    expect(body.model).toBe("anthropic/claude-opus-4.7");
    expect(body).toHaveProperty("max_tokens", 64_000);
    expect(body).toHaveProperty("messages");
    expect(body).not.toHaveProperty("response_format");
    expect(body).not.toHaveProperty("reasoning");
    expect(body).not.toHaveProperty("reasoning_effort");
  });

  it("excludes 404 healthcheck failures from primary pool and never mixes internal models in external mode", () => {
    const status: AiModelHealthcheckStatus = {
      model: "claude-opus-4-7",
      providerScope: "external",
      endpoint: "/chat/completions",
      ok: false,
      checkedAt: new Date(0).toISOString(),
      durationMs: 10,
      statusCode: 404,
      code: "AI_MODEL_HEALTHCHECK_ENDPOINT_NOT_FOUND",
      message: "not found",
      reason: "not found",
      failureKind: "endpoint_not_found",
    };
    const service = new AiModelPoolService(
      fakeConfig() as never,
      new AiModelSelectionService(fakeConfig() as never),
      { snapshot: () => ({ generatedAt: new Date(0).toISOString(), running: false, okCount: 0, failedCount: 1, models: [status] }) } as never,
    );

    const pool = service.resolvePool("requirements_review", {
      mode: "external",
      modelId: AI_EXTERNAL_AUTO_MODEL_ID,
    });

    expect(pool.primary.map((entry) => entry.model)).not.toContain("claude-opus-4-7");
    expect(pool.excluded.map((entry) => entry.model)).toContain("claude-opus-4-7");
    expect([...pool.primary, ...pool.backups, ...pool.excluded]).toEqual(
      expect.not.arrayContaining([
        expect.objectContaining({ providerScope: "internal" }),
      ]),
    );
  });



  it("blocks model fan-out after OpenRouter transport is unavailable from backend runtime", () => {
    const service = new AiProviderBackpressureService(
      fakeConfig() as never,
      { warn: jest.fn(), info: jest.fn() } as never,
    );

    const state = service.recordProviderReadinessTransportFailure({
      model: "provider-preflight",
      providerScope: "external",
      details: {
        errorName: "TypeError",
        errorMessage: "fetch failed",
        causeCode: "ENOTFOUND",
        causeMessage: "getaddrinfo ENOTFOUND openrouter.ai",
      },
    });

    expect(state).toEqual(expect.objectContaining({
      kind: "transport_unavailable",
      providerScope: "external",
      model: null,
      statusCode: 0,
    }));

    expect(() => service.assertCanRequest(target("gpt-5.5", "test_cases")))
      .toThrow(TransientDependencyError);

    try {
      service.assertCanRequest(target("gpt-5.5", "test_cases"));
    } catch (error) {
      expect(error).toEqual(expect.objectContaining({
        code: "AI_PROVIDER_TRANSPORT_UNAVAILABLE",
        retryable: true,
      }));
      expect((error as TransientDependencyError).metadata).toEqual(
        expect.objectContaining({
          providerBackpressureKind: "transport_unavailable",
          providerBackpressureReason: expect.stringContaining("ENOTFOUND"),
        }),
      );
    }
  });

  it("keeps healthcheck transport timeouts advisory and does not poison runtime fan-out", () => {
    const service = new AiProviderBackpressureService(
      fakeConfig() as never,
      { warn: jest.fn(), info: jest.fn() } as never,
    );

    const state = service.recordHealthcheckTransportFailure({
      model: "gpt-5.5",
      providerScope: "external",
      details: {
        errorName: "AbortError",
        errorMessage: "The operation was aborted due to timeout",
      },
    });

    expect(state).toBeNull();
    expect(() => service.assertCanRequest(target("gpt-5.5", "test_cases")))
      .not.toThrow();
  });

  it("halts pending chunks after provider quota is exhausted", async () => {
    const calls: string[] = [];
    const orchestrator = new AiChunkOrchestratorService(
      {
        ai: {
          orchestration: {
            maxParallelChunks: 1,
            maxParallelChunksPerModel: 1,
          },
        },
      } as never,
      {
        resolveExecutionPool: () => ({
          role: "test_cases",
          mode: "external",
          primary: [{ model: "gpt-5.5" }],
          backups: [{ model: "claude-sonnet-4-6" }],
          excluded: [],
        }),
      } as never,
      { warn: jest.fn(), info: jest.fn() } as never,
    );

    const result = await orchestrator.execute({
      streamKind: "test_cases",
      role: "test_cases",
      schemaName: "test_cases",
      modelSelection: { mode: "external", modelId: "external:auto" },
      chunks: ["source-1", "source-2", "source-3"],
      describeChunk: (chunk) => ({
        sourceIds: [chunk],
        evidenceSegmentIds: [],
        aiContextChars: 100,
        wasTruncated: false,
        warnings: [],
      }),
      operation: async ({ attemptModel }) => {
        calls.push(attemptModel);
        throw new ExternalSourceError(
          "AI_PROVIDER_QUOTA_EXHAUSTED",
          "AI provider quota is exhausted",
          {
            status: 429,
            providerBackpressureKind: "quota_exhausted",
            upstreamBodyPreview: '{"error":"Quota exceeded","message":"daily cost limit exceeded"}',
          },
        );
      },
    });

    expect(calls).toEqual(["gpt-5.5"]);
    expect(result.results).toEqual([]);
    expect(result.manifest).toHaveLength(3);
    expect(result.manifest[0]?.attempts).toHaveLength(1);
    expect(result.manifest[0]?.attempts[0]).toMatchObject({
      model: "gpt-5.5",
      failureCode: "AI_PROVIDER_QUOTA_EXHAUSTED",
      httpStatus: 429,
    });
    expect(result.manifest.slice(1).every((entry) =>
      entry.status === "failed" &&
      entry.attempts.length === 0 &&
      entry.warnings.includes("AI_PROVIDER_QUOTA_EXHAUSTED"),
    )).toBe(true);
  });

  it("uses Large Epic policy to avoid fallback fan-out on HTTP 429", async () => {
    const calls: string[] = [];
    const orchestrator = new AiChunkOrchestratorService(
      fakeConfig() as never,
      {
        resolveExecutionPool: () => ({
          role: "test_cases",
          mode: "external",
          primary: [{ model: "gpt-5.5" }, { model: "claude-sonnet-4-6" }],
          backups: [{ model: "gpt-5.4" }],
          excluded: [],
        }),
      } as never,
      { warn: jest.fn(), info: jest.fn() } as never,
    );

    const result = await orchestrator.execute({
      streamKind: "test_cases",
      role: "test_cases",
      schemaName: "test_cases",
      modelSelection: { mode: "external", modelId: "external:auto" },
      chunks: ["source-1", "source-2"],
      describeChunk: (chunk) => ({
        sourceIds: [chunk],
        evidenceSegmentIds: [],
        aiContextChars: 100,
        wasTruncated: false,
        warnings: [],
      }),
      executionPolicy: {
        mode: "large_epic",
        enabled: true,
        sourceCount: 189,
        sourceThreshold: 80,
        streamThreshold: 35,
        trigger: "large_epic",
        globalConcurrency: 1,
        perModelConcurrency: 1,
        maxChunkAttempts: 2,
        checkpointingEnabled: false,
        resumeFailedChunks: true,
        disableFallbackOnRateLimit: true,
        pauseOnProviderQuotaExhaustion: false,
      },
      operation: async ({ attemptModel }) => {
        calls.push(attemptModel);
        throw new ExternalSourceError(
          "AI_COMPLETION_REJECTED",
          "AI provider rate limited this model",
          {
            status: 429,
            providerBackpressureKind: "rate_limited",
          },
        );
      },
    });

    expect(calls).toEqual(["gpt-5.5", "claude-sonnet-4-6"]);
    expect(result.results).toEqual([]);
    expect(result.manifest).toHaveLength(2);
    expect(result.manifest.every((entry) => entry.attempts.length === 1)).toBe(true);
  });

  it("does not fan out requirements review contract failures across models", async () => {
    const calls: string[] = [];
    const orchestrator = new AiChunkOrchestratorService(
      fakeConfig() as never,
      {
        resolveExecutionPool: () => ({
          role: "requirements_review",
          mode: "external",
          primary: [{ model: "gpt-5.5" }, { model: "claude-sonnet-4-6" }],
          backups: [{ model: "gpt-5.4" }],
          excluded: [],
        }),
      } as never,
      { warn: jest.fn(), info: jest.fn() } as never,
    );

    const result = await orchestrator.execute({
      streamKind: "requirements_review",
      role: "requirements_review",
      schemaName: "requirements_review_chunk",
      modelSelection: { mode: "external", modelId: "external:auto" },
      chunks: ["source-1"],
      describeChunk: (chunk) => ({
        sourceIds: [chunk],
        evidenceSegmentIds: [],
        aiContextChars: 100,
        wasTruncated: false,
        warnings: [],
      }),
      operation: async ({ attemptModel }) => {
        calls.push(attemptModel);
        throw new ExternalSourceError(
          "AI_OUTPUT_UNKNOWN_EVIDENCE",
          "Requirements review referenced evidence outside this chunk",
          { status: 422 },
        );
      },
    });

    expect(calls).toEqual(["gpt-5.5"]);
    expect(result.results).toEqual([]);
    expect(result.manifest).toHaveLength(1);
    expect(result.manifest[0]?.status).toBe("failed");
    expect(result.manifest[0]?.attempts).toEqual([
      expect.objectContaining({
        model: "gpt-5.5",
        status: "failed",
        failureCode: "AI_OUTPUT_UNKNOWN_EVIDENCE",
        httpStatus: 422,
      }),
    ]);
  });

  it("records a human-facing startup problem for invalid requirements review schema", async () => {
    const calls: string[] = [];
    const problems = {
      recordRequirementsReviewContextProblem: jest.fn(),
    };
    const orchestrator = new AiChunkOrchestratorService(
      fakeConfig() as never,
      {
        resolveExecutionPool: () => ({
          role: "requirements_review",
          mode: "external",
          primary: [{ model: "gpt-5.5" }, { model: "claude-sonnet-4-6" }],
          backups: [],
          excluded: [],
        }),
      } as never,
      { warn: jest.fn(), info: jest.fn() } as never,
      problems as never,
    );

    const result = await orchestrator.execute({
      streamKind: "requirements_review",
      role: "requirements_review",
      schemaName: "requirements_review_chunk",
      modelSelection: { mode: "external", modelId: "external:auto" },
      chunks: ["source-1"],
      describeChunk: (chunk) => ({
        sourceIds: [chunk],
        evidenceSegmentIds: [],
        aiContextChars: 100,
        wasTruncated: false,
        warnings: [],
      }),
      operation: async ({ attemptModel }) => {
        calls.push(attemptModel);
        throw new AiOutputError(
          "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
          "AI requirements review chunk output did not match the contract",
        );
      },
    });

    expect(calls).toEqual(["gpt-5.5"]);
    expect(result.results).toEqual([]);
    expect(problems.recordRequirementsReviewContextProblem).toHaveBeenCalledWith(
      expect.objectContaining({
        schemaName: "requirements_review_chunk",
        streamKind: "requirements_review",
        role: "requirements_review",
        model: "gpt-5.5",
        code: "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
        chunkId: "requirements_review-chunk-1",
      }),
    );
  });

  it("uses staged checkpoints for chunked medium scopes before Large Epic threshold", async () => {
    type ChunkResult = Readonly<{ ok: string }>;
    const saved: Array<Readonly<{ chunkId: string; result: ChunkResult }>> = [];
    const orchestrator = new AiChunkOrchestratorService(
      fakeConfig() as never,
      {
        resolveExecutionPool: () => ({
          role: "requirements_review",
          mode: "external",
          primary: [{ model: "gpt-5.5" }],
          backups: [],
          excluded: [],
        }),
      } as never,
      { warn: jest.fn(), info: jest.fn() } as never,
    );

    const result = await orchestrator.execute({
      streamKind: "requirements_review",
      role: "requirements_review",
      schemaName: "requirements_review",
      modelSelection: { mode: "external", modelId: "external:auto" },
      chunks: ["source-1", "source-2"],
      describeChunk: (chunk) => ({
        sourceIds: [chunk],
        evidenceSegmentIds: [],
        aiContextChars: 100,
        wasTruncated: false,
        warnings: [],
      }),
      executionPolicy: {
        mode: "chunked_medium",
        enabled: true,
        sourceCount: 52,
        sourceThreshold: 80,
        streamThreshold: 45,
        trigger: "source_count",
        globalConcurrency: 1,
        perModelConcurrency: 1,
        maxChunkAttempts: 2,
        checkpointingEnabled: true,
        resumeFailedChunks: true,
        disableFallbackOnRateLimit: true,
        pauseOnProviderQuotaExhaustion: true,
      },
      checkpoints: {
        loadCompleted: async () => [],
        saveCompleted: async (entry) => {
          saved.push({ chunkId: entry.chunkId, result: entry.result as ChunkResult });
        },
      },
      operation: async ({ chunk }) => ({ ok: chunk }),
    });

    expect(result.results).toEqual([{ ok: "source-1" }, { ok: "source-2" }]);
    expect(saved.map((entry) => entry.chunkId)).toEqual([
      "requirements_review-chunk-1",
      "requirements_review-chunk-2",
    ]);
  });

  it("restores completed Large Epic chunk checkpoints and resumes only missing chunks", async () => {
    type ChunkResult = Readonly<{ ok: string }>;
    const savedResult: ChunkResult = { ok: "restored" };
    const savedManifest: AiChunkManifestEntry = {
      chunkId: "requirements_review-chunk-1",
      streamKind: "requirements_review",
      sourceIds: ["source-1"],
      evidenceSegmentIds: [],
      aiContextChars: 100,
      wasTruncated: false,
      modelAssigned: "gpt-5.5",
      attempts: [
        {
          model: "gpt-5.5",
          status: "succeeded" as const,
          failureCode: null,
          httpStatus: null,
          message: null,
        },
      ],
      status: "succeeded" as const,
      artifactRefs: ["requirements-review-chunk-1"],
      warnings: [],
    };
    const saved: unknown[] = [];
    const calls: string[] = [];
    const orchestrator = new AiChunkOrchestratorService(
      fakeConfig() as never,
      {
        resolveExecutionPool: () => ({
          role: "requirements_review",
          mode: "external",
          primary: [{ model: "gpt-5.5" }],
          backups: [],
          excluded: [],
        }),
      } as never,
      { warn: jest.fn(), info: jest.fn() } as never,
    );

    const result = await orchestrator.execute({
      streamKind: "requirements_review",
      role: "requirements_review",
      schemaName: "requirements_review",
      modelSelection: { mode: "external", modelId: "external:auto" },
      chunks: ["source-1", "source-2"],
      describeChunk: (chunk) => ({
        sourceIds: [chunk],
        evidenceSegmentIds: [],
        aiContextChars: 100,
        wasTruncated: false,
        warnings: [],
      }),
      chunkFingerprint: (_chunk, index) => `fp-${index + 1}`,
      executionPolicy: {
        mode: "large_epic",
        enabled: true,
        sourceCount: 189,
        sourceThreshold: 80,
        streamThreshold: 45,
        trigger: "large_epic",
        globalConcurrency: 1,
        perModelConcurrency: 1,
        maxChunkAttempts: 2,
        checkpointingEnabled: true,
        resumeFailedChunks: true,
        disableFallbackOnRateLimit: true,
        pauseOnProviderQuotaExhaustion: true,
      },
      checkpoints: {
        loadCompleted: async () => [
          {
            chunkId: "requirements_review-chunk-1",
            fingerprint: "fp-1",
            manifest: savedManifest,
            result: savedResult,
            savedAt: new Date(0).toISOString(),
          },
        ],
        saveCompleted: async (entry) => {
          saved.push(entry);
        },
      },
      operation: async ({ chunk }) => {
        calls.push(chunk);
        return { ok: "executed" } satisfies ChunkResult;
      },
    });

    expect(calls).toEqual(["source-2"]);
    expect(saved).toHaveLength(1);
    expect(result.restoredChunks).toBe(1);
    expect(result.executedChunks).toBe(1);
    expect(result.results).toEqual([savedResult, { ok: "executed" }]);
  });

  it("retries resumable Large Epic provider quota failures after provider cooldown", () => {
    const policy = new AnalysisJobRetryPolicyService(fakeConfig() as never);
    const decision = policy.decideFailure(
      {
        jobId: "job-1",
        sessionId: "session-1",
        status: "running",
        attempts: 3,
        maxAttempts: 3,
        runAfter: new Date(0).toISOString(),
        lockedBy: "worker-1",
        lockedAt: null,
        heartbeatAt: null,
        leaseExpiresAt: null,
        lastError: null,
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
        finishedAt: null,
      },
      {
        code: "AI_PROVIDER_QUOTA_EXHAUSTED",
        message: "daily cost limit exceeded",
        retryable: true,
        category: "external_dependency",
        httpStatus: 429,
        metadata: {
          providerBackpressureKind: "quota_exhausted",
          largeEpicResumable: true,
        },
      },
    );

    expect(decision).toMatchObject({
      action: "retry",
      delayMs: 3_600_000,
    });
  });

  it("adds chunk, reducer, final review, final acceptance and documentation stream nodes to workflow draft", () => {
    const nodes: AnalysisPipelineDraftNode[] = [];
    const edges: AnalysisPipelineDraftEdge[] = [];
    const service = new AnalysisPipelineDraftOutputNodesService({
      addChunkNodes: () => ({
        reviewParentIds: ["requirements_review-chunk-1"],
        testCasesParentIds: ["test_cases-chunk-1"],
      }),
    } as never);

    const artifactIds = service.addArtifactNodes(nodes, edges, {
      mode: AnalysisMode.RequirementsReviewAndTestCases,
      parentId: "context",
      tasks: [],
      documentationBindings: [],
    });
    service.addPublicationNodes(nodes, edges, artifactIds, {
      populateTrackerTask: false,
      publishTestCasesToTms: false,
      wikiDocumentation: { writeConsent: true },
    } as never, AnalysisMode.RequirementsReviewAndTestCases);

    expect(nodes.map((node) => node.id)).toEqual(
      expect.arrayContaining([
        "review-reducer",
        "review-final-review",
        "review-final-acceptance",
        "test-cases-reducer",
        "test-cases-final-review",
        "test-cases-final-acceptance",
        "qa-summary-wiki-chunks",
        "qa-summary-wiki-reducer",
        "business-documentation-chunks",
        "business-documentation-reducer",
        "business-documentation-final-review",
      ]),
    );
  });
});
