import type { CreateAnalysisSessionInput } from "../analysis-session/analysis-session.types";

export type StoredCreateAnalysisSessionInput = Readonly<{
  displayName?: unknown;
  trackerReferences?: readonly unknown[];
  documentationBindings?: readonly unknown[];
  mode: CreateAnalysisSessionInput["mode"];
  modelSelection?: unknown;
  language?: unknown;
  template?: unknown;
  populateTrackerTask?: unknown;
  publishTestCasesToTms?: unknown;
  wikiDocumentation?: unknown;
  idempotencyKey: CreateAnalysisSessionInput["idempotencyKey"];
}>;
