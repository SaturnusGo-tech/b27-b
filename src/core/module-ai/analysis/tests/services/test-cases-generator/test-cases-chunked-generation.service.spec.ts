import { TestCasesChunkedGenerationService } from "../../../services/test-cases-generator/chunked/test-cases-chunked-generation.service";
import type { TestCasesGenerationResult } from "../../../types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";

describe("TestCasesChunkedGenerationService", () => {
  it("uses a safeguarded single chunk instead of falling back to the original oversized context", async () => {
    const original = makeContext("original", "x".repeat(500_000));
    const safeguarded = makeContext("safeguarded", "small chunk");
    const generateSingle = jest.fn(async (): Promise<TestCasesGenerationResult> => ({
      artifact: {
        cases: [
          {
            id: "TC-SOVA-1",
            title: "SOVA — проверка",
            objective: "Проверить сценарий",
            preconditions: ["Контекст доступен"],
            steps: [
              {
                action: "Выполнить действие",
                expectedResult: "Результат соответствует требованиям",
              },
            ],
            priority: "high",
            testType: "functional",
            sourceIds: ["tracker:SOVAQA-1"],
          },
        ],
      },
      aiOutboundAuditTrail: [],
    }));

    const service = new TestCasesChunkedGenerationService(
      { execute: jest.fn() } as any,
      { resolve: jest.fn(() => [safeguarded]) } as any,
      { slice: jest.fn(() => null) } as any,
      {} as any,
      {} as any,
      {} as any,
      makeBudgetService() as any,
      { info: jest.fn() } as any,
    );

    const result = await service.generate(
      original,
      null,
      { mode: "external", modelId: "external:auto" },
      generateSingle,
    );

    expect(result).not.toBeNull();
    expect(generateSingle).toHaveBeenCalledTimes(1);
    expect(generateSingle).toHaveBeenCalledWith(safeguarded, null, undefined, undefined, expect.any(Object));
  });

  it("returns null when chunking keeps the original context untouched", async () => {
    const original = makeContext("original", "short context");
    const generateSingle = jest.fn();
    const service = new TestCasesChunkedGenerationService(
      { execute: jest.fn() } as any,
      { resolve: jest.fn(() => [original]) } as any,
      { slice: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      makeBudgetService() as any,
      { info: jest.fn() } as any,
    );

    await expect(service.generate(
      original,
      null,
      { mode: "external", modelId: "external:auto" },
      generateSingle,
    )).resolves.toBeNull();
    expect(generateSingle).not.toHaveBeenCalled();
  });

  it("fails instead of returning an empty artifact when all chunks fail", async () => {
    const firstChunk = makeContext("chunk-1", "first chunk");
    const secondChunk = makeContext("chunk-2", "second chunk");
    const logger = { info: jest.fn(), warn: jest.fn() };
    const service = new TestCasesChunkedGenerationService(
      {
        execute: jest.fn(async () => ({
          results: [],
          manifest: [
            {
              chunkId: "test_cases-chunk-1",
              streamKind: "test_cases",
              sourceIds: ["tracker:SOVAQA-1"],
              evidenceSegmentIds: [],
              aiContextChars: firstChunk.aiContextText.length,
              wasTruncated: false,
              modelAssigned: "gpt-5.5",
              attempts: [{
                model: "gpt-5.5",
                status: "failed",
                failureCode: "AI_COMPLETION_FAILED",
                httpStatus: null,
                message: "fetch failed",
              }],
              status: "failed",
              artifactRefs: [],
              warnings: [],
            },
            {
              chunkId: "test_cases-chunk-2",
              streamKind: "test_cases",
              sourceIds: ["tracker:SOVAQA-1"],
              evidenceSegmentIds: [],
              aiContextChars: secondChunk.aiContextText.length,
              wasTruncated: false,
              modelAssigned: "gpt-5.5",
              attempts: [{
                model: "gpt-5.5",
                status: "failed",
                failureCode: "AI_COMPLETION_FAILED",
                httpStatus: null,
                message: "fetch failed",
              }],
              status: "failed",
              artifactRefs: [],
              warnings: [],
            },
          ],
          restoredChunks: 0,
          executedChunks: 2,
          haltedByProviderQuota: false,
        })),
      } as any,
      { resolve: jest.fn(() => [firstChunk, secondChunk]) } as any,
      { slice: jest.fn(() => null) } as any,
      {} as any,
      {} as any,
      {} as any,
      makeBudgetService() as any,
      logger as any,
    );

    await expect(service.generate(
      firstChunk,
      null,
      { mode: "external", modelId: "external:auto" },
      jest.fn(),
    )).rejects.toMatchObject({
      code: "AI_TEST_CASES_CHUNKED_GENERATION_FAILED",
      retryable: true,
    });
    expect(logger.warn).toHaveBeenCalledWith(
      "Test cases chunking produced no successful artifacts",
      expect.objectContaining({
        operation: "test_cases_chunked_generation_empty_artifact",
        failedChunks: 2,
        failureCodes: ["AI_COMPLETION_FAILED"],
        failedModels: ["gpt-5.5"],
      }),
    );
  });

  it("surfaces provider transport failures as readiness deferral instead of generic chunk failure", async () => {
    const chunk = makeContext("chunk-transport", "chunk");
    const service = new TestCasesChunkedGenerationService(
      {
        execute: jest.fn(async () => ({
          results: [],
          manifest: [
            {
              chunkId: "test_cases-chunk-1",
              streamKind: "test_cases",
              sourceIds: ["tracker:SOVAQA-1"],
              evidenceSegmentIds: [],
              aiContextChars: chunk.aiContextText.length,
              wasTruncated: false,
              modelAssigned: "gpt-5.5",
              attempts: [{
                model: "gpt-5.5",
                status: "failed",
                failureCode: "AI_PROVIDER_TRANSPORT_UNAVAILABLE",
                httpStatus: 0,
                message: "transport unavailable",
              }],
              status: "failed",
              artifactRefs: [],
              warnings: [],
            },
          ],
          restoredChunks: 0,
          executedChunks: 1,
          haltedByProviderQuota: false,
        })),
      } as any,
      { resolve: jest.fn(() => [chunk, makeContext("chunk-transport-2", "chunk 2")]) } as any,
      { slice: jest.fn(() => null) } as any,
      {} as any,
      {} as any,
      {} as any,
      makeBudgetService() as any,
      { info: jest.fn(), warn: jest.fn() } as any,
    );

    await expect(service.generate(
      chunk,
      null,
      { mode: "external", modelId: "external:auto" },
      jest.fn(),
    )).rejects.toMatchObject({
      code: "AI_PROVIDER_TRANSPORT_UNAVAILABLE",
      retryable: true,
      metadata: expect.objectContaining({
        analysisRetryAction: "defer",
        providerReadinessWait: true,
        providerBackpressureKind: "transport_unavailable",
      }),
    });
  });

});

function makeBudgetService() {
  const globalBudget = {
    mode: "global",
    minCount: 25,
    targetCount: 45,
    maxCount: 70,
    chunkCount: 1,
    chunkIndex: null,
    chunkTargetCount: 45,
    chunkMaxCount: 70,
    publicationCap: 100,
    sourceCount: 1,
    trackerTasksCount: 1,
    documentationBindingsCount: 0,
    evidenceSegmentsCount: 0,
  } as const;
  return {
    resolveGlobal: jest.fn(() => globalBudget),
    resolveChunk: jest.fn(() => ({
      ...globalBudget,
      mode: "chunk",
      chunkIndex: 1,
      chunkTargetCount: 3,
      chunkMaxCount: 5,
    })),
    compact: jest.fn((artifact) => artifact),
  };
}

function makeContext(keySuffix: string, aiContextText: string): SourceContext {
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks: [
      {
        sourceId: "tracker:SOVAQA-1",
        key: `SOVAQA-${keySuffix}`,
        title: "Epic",
        browserUrl: "https://issues.example.org/SOVAQA-1",
        description: "Root scope",
        status: "Open",
        priority: null,
        issueType: "Epic",
        tags: ["SOVA"],
        parentKey: null,
        epicKey: null,
        links: [],
        comments: [],
        attachments: [],
        historySignals: [],
        createdAt: null,
        updatedAt: null,
      },
    ],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments: [],
    sourceIndex: {
      primarySourceIds: ["tracker:SOVAQA-1"],
      usedSourceIds: ["tracker:SOVAQA-1"],
    },
    warnings: [],
    aiContextText,
    assembledAt: "2026-06-13T00:00:00.000Z",
  };
}
