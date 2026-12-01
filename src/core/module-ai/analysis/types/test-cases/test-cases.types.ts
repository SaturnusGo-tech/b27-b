import type { AiOutboundAnonymizationAuditRecord } from "../ai-prompt-anonymization/ai-prompt-anonymization.types";
import type {
  AiArtifactSourceLedger,
  AiChunkManifestEntry,
  AiCoverageMapEntry,
} from "../ai-orchestration/ai-orchestration.types";

export type TestCasePriority = "low" | "medium" | "high" | "critical";
export type TestCaseType =
  | "functional"
  | "negative"
  | "integration"
  | "regression"
  | "boundary";

export type TestCasesCoverageKind =
  | "happy_path"
  | "negative"
  | "boundary"
  | "integration"
  | "regression"
  | "clarification_blocked";

export type TestCasesTmsMatchKind =
  | "duplicate_candidate"
  | "same_product_style"
  | "same_domain_preconditions"
  | "same_entrypoint_steps"
  | "weak_reference";

export type TestCaseStep = Readonly<{
  action: string;
  expectedResult: string;
}>;

export type GeneratedTestCaseCustomFields = Readonly<{
  productGroup: string | null;
  product: string | null;
  regression: boolean | null;
}>;

export type GeneratedTestCaseTrace = Readonly<{
  sourceIds: readonly string[];
  evidenceIds?: readonly string[];
  reviewRefs: readonly string[];
  qaFocusRefs?: readonly string[];
  coverageItemIds?: readonly string[];
  tmsKnowledgeExampleIds: readonly string[];
}>;

export type GeneratedTestCase = Readonly<{
  id: string;
  title: string;
  objective: string;
  actor?: string;
  entryPoint?: string;
  testData?: readonly string[];
  preconditions: readonly string[];
  steps: readonly TestCaseStep[];
  coverageReason?: string;
  priority: TestCasePriority;
  testType: TestCaseType;
  customFields?: GeneratedTestCaseCustomFields;
  sourceIds: readonly string[];
  trace?: GeneratedTestCaseTrace;
}>;

export type TestCasesCoveragePlanItem = Readonly<{
  id: string;
  kind: TestCasesCoverageKind;
  priority: TestCasePriority;
  recommendedTestType: TestCaseType;
  titleHint: string;
  humanScenario: string;
  actorHint: string | null;
  entryPointHint: string | null;
  coverageReason: string;
  sourceIds: readonly string[];
  evidenceIds: readonly string[];
  reviewRefs: readonly string[];
  qaFocusRefs: readonly string[];
  questionRefs: readonly string[];
  tmsKnowledgeExampleIds: readonly string[];
  tmsMatchKind: TestCasesTmsMatchKind | null;
  preconditionHints: readonly string[];
  stepHints: readonly string[];
  expectedResultHints: readonly string[];
  blockedByQuestion: string | null;
  productGroupHint: string | null;
  productHint: string | null;
  regressionCandidate: boolean;
}>;

export type TestCasesCoveragePlan = Readonly<{
  version: "test-cases-coverage-plan-v1";
  language: "ru" | "en";
  purpose: string;
  qaWritingStandard: string;
  sourceMode: "review_and_source" | "source_only";
  coverageItems: readonly TestCasesCoveragePlanItem[];
}>;

export type TestCasesGenerationBudget = Readonly<{
  mode: "global" | "chunk";
  minCount: number;
  targetCount: number;
  maxCount: number;
  chunkCount: number;
  chunkIndex: number | null;
  chunkTargetCount: number;
  chunkMaxCount: number;
  publicationCap: number;
  sourceCount: number;
  trackerTasksCount: number;
  documentationBindingsCount: number;
  evidenceSegmentsCount: number;
}>;

export type TestCasesArtifact = Readonly<{
  cases: readonly GeneratedTestCase[];
  sourceLedger?: AiArtifactSourceLedger;
  coverageMap?: readonly AiCoverageMapEntry[];
  chunkManifest?: readonly AiChunkManifestEntry[];
}>;


export type TestCasesGenerationResult = Readonly<{
  artifact: TestCasesArtifact;
  aiOutboundAuditTrail: readonly AiOutboundAnonymizationAuditRecord[];
}>;
