export type TestCasesTmsKnowledgeExampleStep = Readonly<{
  action: string;
  expectedResult: string;
}>;

export type TestCasesTmsKnowledgeExample = Readonly<{
  exampleId: string;
  sourceLabel: string;
  projectId: string;
  webUrl: string;
  score: number;
  matchedSignals: readonly string[];
  title: string;
  description: string | null;
  preconditions: readonly string[];
  steps: readonly TestCasesTmsKnowledgeExampleStep[];
}>;

export type TestCasesTmsKnowledgeProfile = Readonly<{
  version: "tms-knowledge-v1";
  purpose: string;
  productSignals: readonly string[];
  sources: readonly Readonly<{
    label: string;
    projectId: string;
    workspace: string | null;
    webUrl: string;
  }>[];
  fetchedCasesCount: number;
  matchedExamplesCount: number;
  styleGuide: Readonly<{
    titlePatterns: readonly string[];
    commonPreconditions: readonly string[];
    stepActionSamples: readonly string[];
    expectedResultSamples: readonly string[];
    vocabulary: readonly string[];
  }>;
  examples: readonly TestCasesTmsKnowledgeExample[];
}>;

