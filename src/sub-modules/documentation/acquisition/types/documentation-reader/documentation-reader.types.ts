import type {
  DocumentationContentFamily,
} from "../documentation/documentation.types";

export type DocumentationReaderInput = Readonly<{
  sourceId: string;
  finalUrl: string;
  contentType: string;
  body: Buffer;
}>;

export type DocumentationReaderResult = Readonly<{
  text: string;
  contentFamily: DocumentationContentFamily;
  readerToolName: string;
}>;
