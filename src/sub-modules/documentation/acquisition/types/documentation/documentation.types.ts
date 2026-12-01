export type DocumentationSourceKind = "tms" | "wiki" | "tracker" | "generic";
export type DocumentationContentFamily =
  | "html"
  | "text"
  | "markdown"
  | "pdf"
  | "word"
  | "spreadsheet";

export type DocumentationSourceInspection = Readonly<{
  documentationUrl: string;
  sourceKind: DocumentationSourceKind;
}>;

export type DocumentationSourcesInspectionResponse = Readonly<{
  sources: readonly DocumentationSourceInspection[];
}>;

export type DocumentationSource = Readonly<{
  sourceId: string;
  requestedUrl: string;
  finalUrl: string;
  contentType: string;
  contentFamily: DocumentationContentFamily;
  readerToolName: string;
  text: string;
  truncated: boolean;
  fetchedAt: string;
}>;

export type SafeDocumentationTarget = Readonly<{
  url: URL;
  addresses: readonly string[];
}>;

export type DocumentationHttpResponse = Readonly<{
  statusCode: number;
  location: string | null;
  contentType: string | null;
  body: Buffer;
}>;
