import { Injectable } from "@nestjs/common";
import { PDFParse } from "pdf-parse";

import type {
  DocumentationReaderInput,
  DocumentationReaderResult,
} from "../../types/documentation-reader/documentation-reader.types";

@Injectable()
export class DocumentationPdfReaderService {
  readonly toolName = "documentation_pdf_reader";

  canRead(input: DocumentationReaderInput): boolean {
    return this.mime(input.contentType) === "application/pdf" ||
      this.extension(input.finalUrl) === ".pdf";
  }

  async read(input: DocumentationReaderInput): Promise<DocumentationReaderResult> {
    const parser = new PDFParse({ data: input.body });
    try {
      const result = await parser.getText();

      return {
        text: this.normalize(result.text),
        contentFamily: "pdf",
        readerToolName: this.toolName,
      };
    } finally {
      await parser.destroy();
    }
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

  private normalize(value: string): string {
    return value.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").trim();
  }
}
