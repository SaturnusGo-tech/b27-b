import type {
  AiModelTarget,
  AiStructuredOutputRequest,
  AiStructuredOutputResult,
} from "../../../types/ai-completions/ai-completions.types";
import type { AiOutboundPromptAnonymizerService } from "../../ai-outbound-prompt-anonymizer/ai-outbound-prompt-anonymizer.service";

export function prepareAiChatCompletionOutboundInput(
  input: AiStructuredOutputRequest,
  target: AiModelTarget,
  anonymizer: AiOutboundPromptAnonymizerService,
): {
  input: AiStructuredOutputRequest;
  anonymization: ReturnType<AiOutboundPromptAnonymizerService["anonymize"]>;
  audit: AiStructuredOutputResult["outboundAudit"];
} {
  const anonymization = anonymizer.anonymize(
    input.prompt,
    target.outboundAnonymizationMode ?? "withhold_context_text",
  );

  return {
    input: { ...input, prompt: anonymization.prompt },
    anonymization,
    audit: anonymizer.createAuditRecord({
      model: target.model,
      endpoint: target.endpoint,
      schemaName: input.schemaName,
      anonymization,
    }),
  };
}
