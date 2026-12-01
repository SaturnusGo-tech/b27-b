export type VlmVisualSourceType =
  | "image_attachment"
  | "description_image"
  | "comment_image"
  | "screenshot"
  | "pdf_page_image"
  | "diagram"
  | "ui_state";

export type VlmVisualSourceCandidate = Readonly<{
  sourceId: string;
  parentSourceId: string;
  taskKey: string;
  sourceType: VlmVisualSourceType;
  url: string;
  name: string;
  contentType: string | null;
  declaredSizeBytes: number | null;
  contextLabel: string | null;
  contextText: string | null;
}>;

export type VlmStoredVisualAsset = Readonly<{
  source: VlmVisualSourceCandidate;
  hash: string;
  mimeType: string;
  bytes: number;
  storage: "local" | "object_storage";
  fileName: string;
  localPath: string | null;
  objectKey: string | null;
  publicUrl: string | null;
  base64: string;
}>;
