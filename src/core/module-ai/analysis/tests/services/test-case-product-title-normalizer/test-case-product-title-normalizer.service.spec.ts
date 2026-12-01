import { TestCaseProductTitleNormalizerService } from "../../../services/test-case-product-title-normalizer/test-case-product-title-normalizer.service";
import type { TestCasesArtifact } from "../../../types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";

describe("TestCaseProductTitleNormalizerService", () => {
  it("uses root task tags as TMS-searchable title prefix and removes TC numbering", () => {
    const service = new TestCaseProductTitleNormalizerService();
    const artifact = service.normalize(makeArtifact("TC-01: Check refund flow"), makeContext({
      tags: ["Payments"],
      description: "Refund business rules",
    }));

    expect(artifact.cases[0]?.title).toBe("Payments — Check refund flow");
  });

  it("infers a product marker from Epic text when tags are absent", () => {
    const service = new TestCaseProductTitleNormalizerService();
    const artifact = service.normalize(makeArtifact("Создание фискального чека"), makeContext({
      tags: [],
      description: "Цель Epic — обеспечить пробитие фискальных чеков через сервис PSP.",
    }));

    expect(artifact.cases[0]?.title).toBe("PSP — Создание фискального чека");
  });
});

function makeArtifact(title: string): TestCasesArtifact {
  return {
    cases: [
      {
        id: "TC-SOVA-1",
        title,
        objective: "Verify business behavior.",
        preconditions: ["Task context is available"],
        steps: [
          {
            action: "Execute the scenario",
            expectedResult: "The expected result is visible",
          },
        ],
        priority: "high",
        testType: "functional",
        sourceIds: ["tracker:SOVAQA-1"],
      },
    ],
  };
}

function makeContext(input: Readonly<{
  tags: readonly string[];
  description: string;
}>): SourceContext {
  return {
    documentationBindings: [],
    trackerScopeReferences: [],
    trackerTasks: [
      {
        sourceId: "tracker:SOVAQA-1",
        key: "SOVAQA-1",
        title: "Epic",
        browserUrl: "https://issues.example.org/SOVAQA-1",
        description: input.description,
        status: "Open",
        priority: null,
        issueType: "Epic",
        tags: input.tags,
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
    aiContextText: input.description,
    assembledAt: "2026-06-11T00:00:00.000Z",
  };
}
