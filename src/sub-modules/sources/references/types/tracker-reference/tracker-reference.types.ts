export type TrackerReferenceKind = "issue" | "project" | "portfolio";

export type NormalizedTrackerReference = Readonly<{
  input: string;
  kind: TrackerReferenceKind;
  key: string;
  id: string;
  canonicalId: string;
  includeChildTasks: boolean;
  browserUrlBase: string;
  browserUrl: string;
}>;


export type TrackerReferenceCandidate = Readonly<{
  reference: string;
  includeChildTasks: boolean;
}>;
