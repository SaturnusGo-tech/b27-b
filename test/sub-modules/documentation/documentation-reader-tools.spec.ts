import ExcelJS from "exceljs";

import { DocumentationAttachmentBindingService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-attachment-binding/documentation-attachment-binding.service";
import { DocumentationReaderRegistryService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-reader-registry/documentation-reader-registry.service";
import { DocumentationSpreadsheetReaderService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-spreadsheet-reader/documentation-spreadsheet-reader.service";
import { DocumentationTextExtractorService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-text-extractor/documentation-text-extractor.service";
import { DocumentationTextReaderService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-text-reader/documentation-text-reader.service";
import { DocumentationSourceClassifierService } from "../../../src/sub-modules/documentation/acquisition/services/documentation-source-classifier/documentation-source-classifier.service";
import type { TrackerIssueSnapshot } from "../../../src/core/module-tracker/acquisition/types/tracker-issue/tracker-issue.types";

describe("documentation reader tools", () => {
  it("extracts clean text from HTML documentation", async () => {
    const registry = makeRegistry();

    const result = await registry.read({
      sourceId: "doc:1",
      finalUrl: "https://docs.example.org/page",
      contentType: "text/html",
      body: Buffer.from("<html><body><h1>Правила</h1><script>secret()</script><p>Проверить оплату</p></body></html>"),
    });

    expect(result).toMatchObject({
      contentFamily: "html",
      readerToolName: "documentation_text_reader",
    });
    expect(result.text).toContain("Правила");
    expect(result.text).toContain("Проверить оплату");
    expect(result.text).not.toContain("secret");
  });

  it("extracts tabular context from XLSX documentation", async () => {
    const registry = makeRegistry();
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("QA matrix");
    sheet.addRow(["Сценарий", "Ожидание"]);
    sheet.addRow(["Повторная отмена", "Идемпотентный ответ"]);
    const body = Buffer.from(await workbook.xlsx.writeBuffer());

    const result = await registry.read({
      sourceId: "doc:xlsx",
      finalUrl: "https://issues.example.org/attachments/matrix.xlsx",
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      body,
    });

    expect(result).toMatchObject({
      contentFamily: "spreadsheet",
      readerToolName: "documentation_spreadsheet_reader",
    });
    expect(result.text).toContain("Лист: QA matrix");
    expect(result.text).toContain("Повторная отмена | Идемпотентный ответ");
  });

  it("creates documentation bindings from Tracker attachments", () => {
    const service = new DocumentationAttachmentBindingService(
      new DocumentationSourceClassifierService(),
    );

    const bindings = service.fromTrackerTasks([
      {
        sourceId: "tracker:EXAMPLE-1",
        key: "EXAMPLE-1",
        title: "Epic",
        browserUrl: "https://issues.example.org/EXAMPLE-1",
        description: "",
        status: "Open",
        priority: null,
        issueType: "Epic",
        tags: [],
        parentKey: null,
        epicKey: null,
        links: [],
        comments: [],
        historySignals: [],
        attachments: [
          {
            id: "42",
            name: "matrix.xlsx",
            url: "https://issues.example.org/v3/attachments/42",
            contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            size: 1024,
          },
        ],
        createdAt: null,
        updatedAt: null,
      } satisfies TrackerIssueSnapshot,
    ]);

    expect(bindings).toEqual([
      {
        sourceId: "doc:EXAMPLE-1:attachment:42",
        documentationUrl: "https://issues.example.org/v3/attachments/42",
        sourceKind: "generic",
        trackerKey: "EXAMPLE-1",
        trackerSourceId: "tracker:EXAMPLE-1",
        trackerReference: "EXAMPLE-1",
        displayName: "matrix.xlsx",
      },
    ]);
  });

  it("deduplicates repeated attachments and ignores unsupported files before reading", () => {
    const service = new DocumentationAttachmentBindingService(
      new DocumentationSourceClassifierService(),
    );
    const sharedUrl = "https://issues.example.org/v3/attachments/shared";

    const bindings = service.fromTrackerTasks([
      issueWithAttachments("EXAMPLE-1", [
        {
          id: "pdf-1",
          name: "requirements.pdf",
          url: sharedUrl,
          contentType: "application/pdf",
          size: 1024,
        },
        {
          id: "image-1",
          name: "screen.png",
          url: "https://issues.example.org/v3/attachments/image-1",
          contentType: "image/png",
          size: 2048,
        },
      ]),
      issueWithAttachments("EXAMPLE-2", [
        {
          id: "pdf-2",
          name: "requirements-copy.pdf",
          url: sharedUrl,
          contentType: "application/pdf",
          size: 1024,
        },
      ]),
    ]);

    expect(bindings).toHaveLength(1);
    expect(bindings[0]).toMatchObject({
      sourceId: "doc:EXAMPLE-1:attachment:pdf-1",
      documentationUrl: sharedUrl,
      trackerKey: "EXAMPLE-1",
    });
  });
});

function makeRegistry(): DocumentationReaderRegistryService {
  const textExtractor = new DocumentationTextExtractorService();

  return new DocumentationReaderRegistryService(
    {
      canRead: () => false,
      read: async () => {
        throw new Error("PDF reader should not be called in this test");
      },
    } as never,
    {
      canRead: () => false,
      read: async () => {
        throw new Error("Word reader should not be called in this test");
      },
    } as never,
    new DocumentationSpreadsheetReaderService(),
    new DocumentationTextReaderService(textExtractor),
  );
}

function issueWithAttachments(
  key: string,
  attachments: TrackerIssueSnapshot["attachments"],
): TrackerIssueSnapshot {
  return {
    sourceId: `tracker:${key}`,
    key,
    title: key,
    browserUrl: `https://issues.example.org/${key}`,
    description: "",
    status: "Open",
    priority: null,
    issueType: "Task",
    tags: [],
    parentKey: null,
    epicKey: null,
    links: [],
    comments: [],
    historySignals: [],
    attachments,
    createdAt: null,
    updatedAt: null,
  };
}
