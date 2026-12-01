import type { GeneratedTestCase } from "../../../../module-ai/analysis/types/test-cases/test-cases.types";

export type EditableTestCasesSnapshot = Readonly<{
  sessionId: string;
  revision: number;
  cases: readonly GeneratedTestCase[];
  createdAt: string;
  updatedAt: string;
}>;
