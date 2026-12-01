export type AnalysisPipelineDraftNodeKind =
  | "start"
  | "tracker"
  | "comment"
  | "attachment"
  | "image"
  | "history"
  | "context"
  | "browser"
  | "agent"
  | "artifact"
  | "publication"
  | "ready";

export type AnalysisPipelineDraftNodeTone =
  | "neutral"
  | "blue"
  | "green"
  | "amber"
  | "violet";

export type AnalysisPipelineDraftNode = Readonly<{
  id: string;
  kind: AnalysisPipelineDraftNodeKind;
  tone: AnalysisPipelineDraftNodeTone;
  label: string;
  subtitle: string;
  x: number;
  y: number;
}>;

export type AnalysisPipelineDraftEdge = Readonly<{
  id: string;
  from: string;
  to: string;
  label: string | null;
}>;

export type AnalysisPipelineDraft = Readonly<{
  pipelineId: string;
  title: string;
  status: "draft";
  nodes: readonly AnalysisPipelineDraftNode[];
  edges: readonly AnalysisPipelineDraftEdge[];
  summary: Readonly<{
    trackerReferencesCount: number;
    documentationBindingsCount: number;
    mode: string;
    language: "ru" | "en";
    populateTrackerTask: boolean;
    publishTestCasesToTms: boolean;
    wikiWriteConsent: boolean;
  }>;
}>;
