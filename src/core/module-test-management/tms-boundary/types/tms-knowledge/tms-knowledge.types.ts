import type { TmsKnowledgeSourceConfig } from "../../../../../shared/config/types/app-config/app-config.types";

export type TmsKnowledgeTestCaseStep = Readonly<{
  action: string;
  expectedResult: string;
}>;

export type TmsKnowledgeTestCase = Readonly<{
  source: TmsKnowledgeSourceConfig;
  id: string | null;
  title: string;
  description: string | null;
  preconditions: readonly string[];
  steps: readonly TmsKnowledgeTestCaseStep[];
  tags: readonly string[];
  priority: string | null;
}>;

