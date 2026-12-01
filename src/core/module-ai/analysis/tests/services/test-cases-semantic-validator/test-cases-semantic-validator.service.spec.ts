import { TestCasesSemanticValidatorService } from "../../../services/test-cases-semantic-validator/test-cases-semantic-validator.service";
import type { TestCasesArtifact } from "../../../types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";

describe("TestCasesSemanticValidatorService", () => {
  it("repairs evidence-level tracker source ids to canonical task source ids", () => {
    const service = new TestCasesSemanticValidatorService();
    const artifact = service.validate(
      makeArtifact([
        "tracker:SOVAQA-1:description",
        "tracker:SOVAQA-1:comment:1",
        "SOVAQA-1",
      ]),
      makeContext(),
    );

    expect(artifact.cases[0]?.sourceIds).toEqual(["tracker:SOVAQA-1"]);
  });

  it("rejects unrepairable source ids instead of assigning fallback traceability", () => {
    const service = new TestCasesSemanticValidatorService();

    expect(() =>
      service.validate(
        makeArtifact(["tracker:UNKNOWN-404"]),
        makeContext(),
      ),
    ).toThrow(expect.objectContaining({ code: "AI_OUTPUT_UNKNOWN_SOURCE" }));
  });

  it("rejects missing source ids instead of assigning fallback traceability", () => {
    const service = new TestCasesSemanticValidatorService();

    expect(() =>
      service.validate(
        makeArtifact([]),
        makeContext(),
      ),
    ).toThrow(expect.objectContaining({ code: "AI_OUTPUT_UNKNOWN_SOURCE" }));
  });
});

function makeArtifact(sourceIds: readonly string[]): TestCasesArtifact {
  return {
    cases: [
      {
        id: "TC-SOVA-1",
        title: "SOVA — проверка сценария",
        objective: "Проверить сценарий по источнику.",
        preconditions: ["Контекст задачи доступен"],
        steps: [
          {
            action: "Выполнить действие из требования",
            expectedResult: "Результат соответствует требованию",
          },
        ],
        priority: "high",
        testType: "functional",
        sourceIds,
      },
    ],
  };
}

function makeContext(): SourceContext {
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks: [
      {
        sourceId: "tracker:SOVAQA-1",
        key: "SOVAQA-1",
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
        comments: [{ author: "robot", createdAt: null, text: "Комментарий" }],
        attachments: [],
        historySignals: [],
        createdAt: null,
        updatedAt: null,
      },
    ],
    trackerMisses: [],
    trackerWarnings: [],
    evidenceSegments: [
      {
        evidenceId: "evidence:sovaqa-1-description",
        sourceId: "tracker:SOVAQA-1:description",
        sourceKind: "tracker",
        evidenceKind: "tracker_description",
        label: "Описание",
        quote: "Root scope",
        href: "https://issues.example.org/SOVAQA-1",
      },
    ],
    sourceIndex: {
      primarySourceIds: ["tracker:SOVAQA-1"],
      usedSourceIds: ["tracker:SOVAQA-1"],
    },
    warnings: [],
    aiContextText: "sourceId=tracker:SOVAQA-1:description",
    assembledAt: "2026-06-13T00:00:00.000Z",
  };
}
