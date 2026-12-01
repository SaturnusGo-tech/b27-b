import { Injectable } from "@nestjs/common";
import ExcelJS from "exceljs";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type {
  DocumentationReaderInput,
  DocumentationReaderResult,
} from "../../types/documentation-reader/documentation-reader.types";

const MAX_SHEETS = 20;
const MAX_ROWS_PER_SHEET = 2_000;
const MAX_COLUMNS_PER_ROW = 80;

@Injectable()
export class DocumentationSpreadsheetReaderService {
  readonly toolName = "documentation_spreadsheet_reader";

  canRead(input: DocumentationReaderInput): boolean {
    const mime = this.mime(input.contentType);
    const extension = this.extension(input.finalUrl);

    return (
      mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      mime === "application/vnd.ms-excel" ||
      mime === "text/csv" ||
      mime === "application/csv" ||
      extension === ".xlsx" ||
      extension === ".xls" ||
      extension === ".csv"
    );
  }

  async read(input: DocumentationReaderInput): Promise<DocumentationReaderResult> {
    if (this.isLegacyXls(input)) {
      throw new DomainValidationError(
        "DOCUMENT_LEGACY_SPREADSHEET_UNSUPPORTED",
        "Legacy XLS documents are not supported by the safe spreadsheet reader",
      );
    }

    const text = this.isCsv(input)
      ? this.csvText(input.body)
      : await this.xlsxText(input.body);

    return {
      text,
      contentFamily: "spreadsheet",
      readerToolName: this.toolName,
    };
  }

  private async xlsxText(body: Buffer): Promise<string> {
    const workbook = new ExcelJS.Workbook();
    const loadBody = Buffer.from(body) as unknown as Parameters<typeof workbook.xlsx.load>[0];
    await workbook.xlsx.load(loadBody);

    return workbook.worksheets.slice(0, MAX_SHEETS)
      .map((sheet) => this.sheetText(sheet))
      .filter((sheet) => sheet.length > 0)
      .join("\n\n");
  }

  private csvText(body: Buffer): string {
    const lines = body
      .toString("utf8")
      .replace(/\u0000/g, "")
      .split(/\r?\n/g)
      .slice(0, MAX_ROWS_PER_SHEET)
      .map((line) =>
        line
          .split(",")
          .slice(0, MAX_COLUMNS_PER_ROW)
          .map((cell) => cell.replace(/^"|"$/g, "").replace(/\s+/g, " ").trim())
          .filter((cell) => cell.length > 0)
          .join(" | "),
      )
      .filter((line) => line.length > 0);

    return ["Лист: CSV", ...lines].join("\n");
  }

  private sheetText(sheet: ExcelJS.Worksheet): string {
    const lines: string[] = [];

    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > MAX_ROWS_PER_SHEET) return;

      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      const line = values
        .slice(0, MAX_COLUMNS_PER_ROW)
        .map((cell) => this.cellText(cell))
        .filter((cell) => cell.length > 0)
        .join(" | ");

      if (line) {
        lines.push(line);
      }
    });

    return lines.length > 0
      ? [`Лист: ${sheet.name}`, ...lines].join("\n")
      : "";
  }

  private cellText(cell: unknown): string {
    if (cell === null || cell === undefined) return "";
    if (cell instanceof Date) return cell.toISOString();
    if (typeof cell === "object") {
      const record = cell as Record<string, unknown>;
      const text = record.text ?? record.result ?? record.hyperlink ?? record.formula;
      return String(text ?? "").replace(/\s+/g, " ").trim();
    }

    return String(cell).replace(/\s+/g, " ").trim();
  }

  private mime(contentType: string): string {
    return contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  }

  private extension(rawUrl: string): string {
    try {
      const pathname = new URL(rawUrl).pathname.toLowerCase();
      return pathname.match(/\.[a-z0-9]+$/)?.[0] ?? "";
    } catch {
      return "";
    }
  }

  private isLegacyXls(input: DocumentationReaderInput): boolean {
    return this.mime(input.contentType) === "application/vnd.ms-excel" ||
      this.extension(input.finalUrl) === ".xls";
  }

  private isCsv(input: DocumentationReaderInput): boolean {
    return this.mime(input.contentType) === "text/csv" ||
      this.mime(input.contentType) === "application/csv" ||
      this.extension(input.finalUrl) === ".csv";
  }
}
