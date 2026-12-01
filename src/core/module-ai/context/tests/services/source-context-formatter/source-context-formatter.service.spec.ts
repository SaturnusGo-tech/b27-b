import { SourceContextFormatterService } from "../../../services/source-context-formatter/source-context-formatter.service";

describe("SourceContextFormatterService", () => {
  it("keeps evidence segments whose source id extends the tracker task source id", () => {
    const formatter = new SourceContextFormatterService();

    const result = formatter.format({
      documentationBindings: [],
      scopeReferences: [],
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
          tags: [],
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
      evidenceSegments: [
        {
          evidenceId: "evidence:sovaqa-1-description",
          sourceId: "tracker:SOVAQA-1:description",
          sourceKind: "tracker",
          evidenceKind: "tracker_description",
          label: "Описание",
          quote: "Важное требование из описания",
          href: "https://issues.example.org/SOVAQA-1",
        },
      ],
      maxChars: 20_000,
    } as never);

    expect(result.text).toContain("sourceId=tracker:SOVAQA-1");
    expect(result.text).toContain("evidenceId=evidence:sovaqa-1-description");
    expect(result.text).toContain("Важное требование из описания");
  });
});
