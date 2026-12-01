import { TestCasesGenerationBudgetService } from "../../../services/test-cases-generator/budget/test-cases-generation-budget.service";
import type { GeneratedTestCase } from "../../../types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";

describe("TestCasesGenerationBudgetService", () => {
  it("treats legacy bulk targets as quality caps instead of publishing bulk volume", () => {
    const service = new TestCasesGenerationBudgetService(
      {
        testCases: {
          generationBudget: {
            minCount: 25,
            targetCount: 45,
            maxCount: 70,
            maxCasesPerChunk: 5,
          },
        },
        tms: { maxCasesPerPublication: 100 },
      } as any,
      { info: jest.fn(), warn: jest.fn() } as any,
    );
    const context = makeContext(30);
    const budget = service.resolveGlobal(context, 12);
    const artifact = { cases: Array.from({ length: 171 }, (_, index) => makeCase(index)) };

    const compacted = service.compact(artifact, context, budget);

    expect(budget.minCount).toBe(1);
    expect(budget.targetCount).toBe(22);
    expect(budget.maxCount).toBe(30);
    expect(compacted.cases).toHaveLength(22);
    expect(compacted.cases[0]?.id).toBe("TC-001");
    expect(compacted.cases.at(-1)?.id).toBe("TC-022");
  });

  it("distributes a small per-chunk budget from the global target", () => {
    const service = new TestCasesGenerationBudgetService(
      {
        testCases: {
          generationBudget: {
            minCount: 25,
            targetCount: 45,
            maxCount: 70,
            maxCasesPerChunk: 5,
          },
        },
        tms: { maxCasesPerPublication: 100 },
      } as any,
      { info: jest.fn(), warn: jest.fn() } as any,
    );
    const context = makeContext(30);
    const globalBudget = service.resolveGlobal(context, 20);
    const firstChunkBudget = service.resolveChunk(globalBudget, 1, context);
    const lastChunkBudget = service.resolveChunk(globalBudget, 20, context);

    expect(firstChunkBudget.chunkTargetCount).toBe(2);
    expect(firstChunkBudget.chunkMaxCount).toBe(3);
    expect(lastChunkBudget.chunkTargetCount).toBe(1);
    expect(lastChunkBudget.chunkMaxCount).toBe(3);
  });

  it("does not pad generic low-value cases when stronger scenarios are fewer", () => {
    const service = new TestCasesGenerationBudgetService(
      {
        testCases: {
          generationBudget: {
            minCount: 25,
            targetCount: 45,
            maxCount: 70,
            maxCasesPerChunk: 8,
          },
        },
        tms: { maxCasesPerPublication: 100 },
      } as any,
      { info: jest.fn(), warn: jest.fn() } as any,
    );
    const context = makeContext(10);
    const budget = service.resolveGlobal(context, 1);
    const artifact = {
      cases: [
        makeCase(0),
        ...Array.from({ length: 20 }, (_, index) => makeGenericCase(index + 1)),
      ],
    };

    const compacted = service.compact(artifact, context, budget);

    expect(compacted.cases).toHaveLength(1);
    expect(compacted.cases[0]?.title).toBe("SOVA — сценарий 0");
  });
});

function makeCase(index: number): GeneratedTestCase {
  const sourceId = `tracker:SOVA-${(index % 30) + 1}`;
  const priority = index % 5 === 0 ? "critical" : index % 3 === 0 ? "high" : "medium";
  return {
    id: `TC-RAW-${index}`,
    title: `SOVA — сценарий ${index}`,
    objective: `Проверить пользовательский сценарий ${index} с конкретным ожидаемым результатом`,
    preconditions: ["Открыт тестовый стенд SOVA, пользователь авторизован под тестовой ролью"],
    steps: [
      {
        action: `Открыть экран сценария ${index} и выполнить проверяемое действие`,
        expectedResult: `Система показывает ожидаемый результат для сценария ${index}`,
      },
    ],
    priority,
    testType: index % 4 === 0 ? "negative" : "functional",
    sourceIds: [sourceId],
    trace: {
      sourceIds: [sourceId],
      reviewRefs: [],
      tmsKnowledgeExampleIds: [],
    },
  };
}

function makeGenericCase(index: number): GeneratedTestCase {
  const sourceId = `tracker:SOVA-${(index % 10) + 1}`;
  return {
    id: `TC-GENERIC-${index}`,
    title: `SOVA — общая проверка ${index}`,
    objective: `Проверить общий сценарий ${index}`,
    preconditions: ["Открыт тестовый стенд"],
    steps: [
      {
        action: `Выполнить действие ${index}`,
        expectedResult: `Показан результат ${index}`,
      },
    ],
    priority: "medium",
    testType: "functional",
    sourceIds: [sourceId],
    trace: {
      sourceIds: [sourceId],
      reviewRefs: [],
      tmsKnowledgeExampleIds: [],
    },
  };
}

function makeContext(sourceCount: number): SourceContext {
  const trackerTasks = Array.from({ length: sourceCount }, (_, index) => ({
    sourceId: `tracker:SOVA-${index + 1}`,
    key: `SOVA-${index + 1}`,
    title: `Task ${index + 1}`,
    browserUrl: `https://issues.example.org/SOVA-${index + 1}`,
    description: "Scope",
    status: "Open",
    priority: null,
    issueType: "Task",
    tags: ["SOVA"],
    parentKey: null,
    epicKey: null,
    links: [],
    comments: [],
    attachments: [],
    historySignals: [],
    createdAt: null,
    updatedAt: null,
  }));
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks,
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments: [],
    sourceIndex: {
      primarySourceIds: trackerTasks.map((task) => task.sourceId),
      usedSourceIds: trackerTasks.map((task) => task.sourceId),
    },
    warnings: [],
    aiContextText: "context",
    assembledAt: "2026-06-16T00:00:00.000Z",
  };
}
