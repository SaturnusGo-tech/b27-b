import { Injectable } from "@nestjs/common";
import * as mammoth from "mammoth";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type {
  DocumentationReaderInput,
  DocumentationReaderResult,
} from "../../types/documentation-reader/documentation-reader.types";

@Injectable()
export class DocumentationWordReaderService {
  readonly toolName = "documentation_word_reader";

  canRead(input: DocumentationReaderInput): boolean {
    const mime = this.mime(input.contentType);
    const extension = this.extension(input.finalUrl);

    return (
      mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      extension === ".docx" ||
      mime === "application/msword" ||
      extension === ".doc"
    );
  }

  async read(input: DocumentationReaderInput): Promise<DocumentationReaderResult> {
    if (this.mime(input.contentType) === "application/msword" || this.extension(input.finalUrl) === ".doc") {
      throw new DomainValidationError(
        "DOCUMENT_LEGACY_WORD_UNSUPPORTED",
        "Legacy DOC documents are not supported by the safe document reader",
      );
    }

    const result = await mammoth.extractRawText({ buffer: input.body });

    return {
      text: this.normalize(result.value),
      contentFamily: "word",
      readerToolName: this.toolName,
    };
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
    return value.replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
  }
}
