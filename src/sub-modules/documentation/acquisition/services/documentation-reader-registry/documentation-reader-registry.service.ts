import { Injectable } from "@nestjs/common";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type {
  DocumentationReaderInput,
  DocumentationReaderResult,
} from "../../types/documentation-reader/documentation-reader.types";
import { DocumentationPdfReaderService } from "../documentation-pdf-reader/documentation-pdf-reader.service";
import { DocumentationSpreadsheetReaderService } from "../documentation-spreadsheet-reader/documentation-spreadsheet-reader.service";
import { DocumentationTextReaderService } from "../documentation-text-reader/documentation-text-reader.service";
import { DocumentationWordReaderService } from "../documentation-word-reader/documentation-word-reader.service";

@Injectable()
export class DocumentationReaderRegistryService {
  public constructor(
    private readonly pdf: DocumentationPdfReaderService,
    private readonly word: DocumentationWordReaderService,
    private readonly spreadsheet: DocumentationSpreadsheetReaderService,
    private readonly text: DocumentationTextReaderService,
  ) {}

  async read(input: DocumentationReaderInput): Promise<DocumentationReaderResult> {
    const tool = [
      this.pdf,
      this.word,
      this.spreadsheet,
      this.text,
    ].find((candidate) => candidate.canRead(input));

    if (!tool) {
      throw new DomainValidationError(
        "DOCUMENT_CONTENT_TYPE_UNSUPPORTED",
        "Documentation source content type is not supported",
        {
          contentType: input.contentType,
        },
      );
    }

    const result = await tool.read(input);

    return {
      ...result,
      text: result.text.replace(/\u0000/g, "").trim(),
    };
  }
}
