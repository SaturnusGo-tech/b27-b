import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { AiOutputError } from "../../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { AiStructuredOutputRequest } from "../../../types/ai-completions/ai-completions.types";
import {
  testCasesArtifactSchema,
  testCasesJsonSchema,
} from "../../../schema/test-cases/test-cases.schema";
import type {
  TestCasesArtifact,
  TestCasesGenerationResult,
} from "../../../types/test-cases/test-cases.types";
import { AiExternalAcceptanceService } from "../../ai-external-acceptance/ai-external-acceptance.service";
import { TestCasesSemanticValidatorService } from "../../test-cases-semantic-validator/test-cases-semantic-validator.service";

@Injectable()
export class TestCasesAcceptanceService {
  constructor(
    private readonly config: AppConfigService,
    private readonly externalAcceptance: AiExternalAcceptanceService,
    private readonly semanticValidator: TestCasesSemanticValidatorService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async accept(
    request: AiStructuredOutputRequest & Readonly<{
      schemaName: "test_cases";
      schema: typeof testCasesJsonSchema;
    }>,
    context: SourceContext,
    primaryUsedExternalModel: boolean,
  ): Promise<TestCasesGenerationResult | null> {
    if (primaryUsedExternalModel) {
      this.logger.info("External test cases acceptance skipped because primary target was already external", {
        schemaName: request.schemaName,
      });

      return null;
    }

    try {
      const raw = await this.externalAcceptance.accept(request);

      if (!raw) {
        return null;
      }

      return {
        artifact: this.parseAndValidate(raw.output, context),
        aiOutboundAuditTrail: raw.outboundAudit ? [raw.outboundAudit] : [],
      };
    } catch (error) {
      if (this.config.ai.externalAcceptanceRequired) {
        throw error;
      }

      this.logger.warn("External test cases acceptance ignored", {
        schemaName: request.schemaName,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });

      return null;
    }
  }

  private parseAndValidate(
    output: unknown,
    context: SourceContext,
  ): TestCasesArtifact {
    const parsed = testCasesArtifactSchema.safeParse(output);

    if (!parsed.success) {
      throw new AiOutputError(
        "AI_TEST_CASES_SCHEMA_INVALID",
        "AI test cases output did not match the contract",
      );
    }

    return this.semanticValidator.validate(parsed.data, context);
  }
}
