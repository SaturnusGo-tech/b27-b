import { Injectable } from "@nestjs/common";

import type {
  DocumentationReaderInput,
  DocumentationReaderResult,
} from "../../types/documentation-reader/documentation-reader.types";
import { DocumentationTextExtractorService } from "../documentation-text-extractor/documentation-text-extractor.service";

@Injectable()
export class DocumentationTextReaderService {
  readonly toolName = "documentation_text_reader";

  public constructor(private readonly extractor: DocumentationTextExtractorService) {}

  canRead(input: DocumentationReaderInput): boolean {
    const mime = this.mime(input.contentType);
    return (
      mime === "text/html" ||
      mime === "application/xhtml+xml" ||
      mime === "text/plain" ||
      mime === "text/markdown" ||
      mime === "application/markdown"
    );
  }

  read(input: DocumentationReaderInput): DocumentationReaderResult {
    const mime = this.mime(input.contentType);

    return {
      text: this.extractor.extract(input.body, input.contentType),
      contentFamily:
        mime === "text/markdown" || mime === "application/markdown"
          ? "markdown"
          : mime === "text/html" || mime === "application/xhtml+xml"
            ? "html"
            : "text",
      readerToolName: this.toolName,
    };
  }

  private mime(contentType: string): string {
    return contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  }
}
