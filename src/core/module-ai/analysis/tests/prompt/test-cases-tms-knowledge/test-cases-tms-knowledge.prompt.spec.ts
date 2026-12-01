import { buildTestCasesPrompt } from "../../../prompt/test-cases/test-cases.prompt";
import type { TestCasesTmsKnowledgeProfile } from "../../../types/test-cases-tms-knowledge/test-cases-tms-knowledge.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";

describe("buildTestCasesPrompt TMS knowledge", () => {
  it("adds read-only TMS reference knowledge without turning it into source evidence", () => {
    const prompt = buildTestCasesPrompt(
      makeContext(),
      null,
      makePromptContext(),
      makeKnowledgeProfile(),
    );

    expect(prompt).toContain("TMS_REFERENCE_KNOWLEDGE:");
    expect(prompt).toContain("tms-knowledge-v1");
    expect(prompt).toContain("никогда не копируй существующие TMS-кейсы");
    expect(prompt).toContain("Senior QA — Подписка — успешное оформление");
  });
});

function makePromptContext(): any {
  return {
    language: "ru",
    template: {
      code: "requirements_completeness_review",
      version: "1.0.0",
      testCaseInstructions: ["Фокус: продуктовые тест-кейсы."],
    },
    topology: {
      scopeId: "scope:EXAMPLE-1",
      scopeIndex: 1,
      scopesTotal: 1,
      includeChildTasks: true,
      trackerTaskCount: 1,
      documentationCount: 0,
      hasDocumentation: false,
      hasTrackerMisses: false,
      hasTrackerWarnings: false,
    },
  };
}

function makeContext(): SourceContext {
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks: [
      {
        sourceId: "tracker:EXAMPLE-1",
        key: "EXAMPLE-1",
        title: "Подписка на домофон",
        browserUrl: "https://issues.example.org/EXAMPLE-1",
        description: "Проверить сценарии подписки",
        status: "Open",
        priority: null,
        issueType: "Epic",
        tags: ["Подписка"],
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
      primarySourceIds: ["tracker:EXAMPLE-1"],
      usedSourceIds: ["tracker:EXAMPLE-1"],
    },
    warnings: [],
    aiContextText: "sourceId=tracker:EXAMPLE-1 title=Подписка",
    assembledAt: "2026-06-14T00:00:00.000Z",
  };
}

function makeKnowledgeProfile(): TestCasesTmsKnowledgeProfile {
  return {
    version: "tms-knowledge-v1",
    purpose: "read-only",
    productSignals: ["подписка"],
    sources: [
      {
        label: "mobile",
        projectId: "curly-example-explore",
        workspace: "example_exploring",
        webUrl: "https://qa.example.org/tms/projects/curly-example-explore/testcases",
      },
    ],
    fetchedCasesCount: 1,
    matchedExamplesCount: 1,
    styleGuide: {
      titlePatterns: ["Senior QA — Подписка — успешное оформление"],
      commonPreconditions: ["Пользователь авторизован в мобильном приложении."],
      stepActionSamples: ["Открыть экран подписки."],
      expectedResultSamples: ["Отображается актуальное состояние подписки."],
      vocabulary: ["подписка"],
    },
    examples: [
      {
        exampleId: "mobile:test-case",
        sourceLabel: "mobile",
        projectId: "curly-example-explore",
        webUrl: "https://qa.example.org/tms/projects/curly-example-explore/testcases",
        score: 8,
        matchedSignals: ["подписка"],
        title: "Senior QA — Подписка — успешное оформление",
        description: "Пример структуры, не источник требований.",
        preconditions: ["Пользователь авторизован в мобильном приложении."],
        steps: [
          {
            action: "Открыть экран подписки.",
            expectedResult: "Отображается актуальное состояние подписки.",
          },
        ],
      },
    ],
  };
}

