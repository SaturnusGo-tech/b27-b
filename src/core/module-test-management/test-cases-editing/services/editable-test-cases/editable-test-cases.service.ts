import { Injectable } from "@nestjs/common";
import { z } from "zod";

import { StateConflictError } from "../../../../../shared/errors/exceptions/conflict/conflict.error";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type { GeneratedTestCase } from "../../../../module-ai/analysis/types/test-cases/test-cases.types";
import { generatedTestCaseSchema } from "../../../../module-ai/analysis/schema/test-cases/test-cases.schema";
import type { TestCasesArtifact } from "../../../../module-ai/analysis/types/test-cases/test-cases.types";
import type { EditableTestCasesSnapshot } from "../../types/editable-test-cases/editable-test-cases.types";
import { EditableTestCasesRepository } from "../../repositories/editable-test-cases/editable-test-cases.repository";

const editableCasesSchema = z.array(generatedTestCaseSchema).max(3_600);

@Injectable()
export class EditableTestCasesService {
  public constructor(private readonly repository: EditableTestCasesRepository) {}

  async seedFromGeneratedArtifact(
    sessionId: string,
    artifact: TestCasesArtifact,
  ): Promise<void> {
    await this.repository.seedGeneratedCases(sessionId, artifact.cases);
  }

  async get(
    sessionId: string,
    userId: string,
  ): Promise<EditableTestCasesSnapshot> {
    const snapshot = await this.repository.findBySessionId(sessionId, userId);
    if (!snapshot) {
      throw new StateConflictError(
        "TEST_CASES_NOT_AVAILABLE",
        "Editable test cases are not available for this session",
      );
    }

    return {
      ...snapshot,
      cases: this.parseCases(snapshot.cases),
    };
  }

  async replace(
    sessionId: string,
    userId: string,
    expectedRevision: number,
    cases: readonly GeneratedTestCase[],
  ): Promise<EditableTestCasesSnapshot> {
    const parsedCases = this.parseCases(cases);
    return this.repository.replaceCases(
      sessionId,
      userId,
      expectedRevision,
      parsedCases,
    );
  }

  async updateOne(
    sessionId: string,
    userId: string,
    caseId: string,
    expectedRevision: number,
    testCase: GeneratedTestCase,
  ): Promise<EditableTestCasesSnapshot> {
    if (testCase.id !== caseId) {
      throw new DomainValidationError(
        "TEST_CASE_PATH_BODY_MISMATCH",
        "Test case identifier in path and body must match",
      );
    }

    const current = await this.get(sessionId, userId);
    const index = current.cases.findIndex((item) => item.id === caseId);
    if (index < 0) {
      throw new StateConflictError(
        "TEST_CASE_NOT_FOUND_IN_EDITABLE_SET",
        "Test case is not present in the editable set",
      );
    }

    const nextCases = current.cases.map((item) =>
      item.id === caseId ? testCase : item,
    );
    return this.replace(sessionId, userId, expectedRevision, nextCases);
  }

  async deleteOne(
    sessionId: string,
    userId: string,
    caseId: string,
    expectedRevision: number,
  ): Promise<EditableTestCasesSnapshot> {
    const current = await this.get(sessionId, userId);
    const nextCases = current.cases.filter((item) => item.id !== caseId);

    if (nextCases.length === current.cases.length) {
      throw new StateConflictError(
        "TEST_CASE_NOT_FOUND_IN_EDITABLE_SET",
        "Test case is not present in the editable set",
      );
    }

    return this.replace(sessionId, userId, expectedRevision, nextCases);
  }

  private parseCases(cases: readonly GeneratedTestCase[]): readonly GeneratedTestCase[] {
    const parsed = editableCasesSchema.safeParse(cases);
    if (!parsed.success) {
      throw new DomainValidationError(
        "EDITABLE_TEST_CASES_INVALID",
        "Editable test cases do not match the required structure",
      );
    }
    return parsed.data;
  }
}
