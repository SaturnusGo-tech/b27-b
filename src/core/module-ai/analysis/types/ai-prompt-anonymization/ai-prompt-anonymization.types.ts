export type AiPromptAnonymizationMode =
  | "withhold_context_text"
  | "preserve_context_semantics";

export type AiPromptAnonymizationReason =
  | "tracker_identity"
  | "source_identity"
  | "evidence_identity"
  | "documentation_link"
  | "account_identity"
  | "authentication_value"
  | "person_name"
  | "phone_number"
  | "staff_identity"
  | "secret_like_value"
  | "network_identity"
  | "long_business_identifier"
  | "business_context_text";

export type AiPromptAnonymizationReplacement = Readonly<{
  original: string;
  replacement: string;
  reason: AiPromptAnonymizationReason;
}>;

export type AiPromptAnonymizationResult = Readonly<{
  prompt: string;
  replacements: readonly AiPromptAnonymizationReplacement[];
  mode: AiPromptAnonymizationMode;
}>;

export type AiPromptAnonymizationPattern = Readonly<{
  reason: AiPromptAnonymizationReason;
  prefix: string;
  regex: RegExp;
}>;

export type AiOutboundAnonymizationRedaction = Readonly<{
  replacement: string;
  reason: AiPromptAnonymizationReason;
}>;

export type AiOutboundAnonymizationAuditRecord = Readonly<{
  provider: "external";
  model: string;
  endpoint: string;
  schemaName: string;
  anonymizedAt: string;
  proofText: string;
  anonymizedPrompt: string;
  redactions: readonly AiOutboundAnonymizationRedaction[];
}>;
