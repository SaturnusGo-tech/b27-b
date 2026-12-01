import type { AiPromptAnonymizationPattern } from "../../types/ai-prompt-anonymization/ai-prompt-anonymization.types";

export const AI_PROMPT_ANONYMIZATION_STRUCTURED_VALUE_PATTERNS = [
  {
    key: "evidenceId",
    reason: "evidence_identity",
    prefix: "EVIDENCE",
    regex: /(\bevidenceId=)([^\n]+)/g,
  },
  {
    key: "sourceId",
    reason: "source_identity",
    prefix: "SOURCE",
    regex: /(\bsourceId=)([^\n]+)/g,
  },
  {
    key: "trackerSourceId",
    reason: "source_identity",
    prefix: "SOURCE",
    regex: /(\btrackerSourceId=)([^\n]+)/g,
  },
  {
    key: "userIdentity",
    reason: "staff_identity",
    prefix: "ACCOUNT",
    regex:
      /(\b(?:author|assignee|reporter|createdBy|updatedBy|login|staff|user|userId|uid)=)([^\n]+)/gi,
  },
] as const;

export const AI_PROMPT_ANONYMIZATION_METADATA_LINE_PATTERNS = [
  /^(title=).+$/gm,
  /^(url=).+$/gm,
  /^(trackerKey=).+$/gm,
  /^(trackerReference=).+$/gm,
  /^(key=).+$/gm,
  /^(parent=).+$/gm,
  /^(epic=).+$/gm,
  /^(relations=).+$/gm,
  /^(label=).+$/gm,
  /^(author=).+$/gim,
  /^(assignee=).+$/gim,
  /^(reporter=).+$/gim,
  /^(createdBy=).+$/gim,
  /^(updatedBy=).+$/gim,
  /^(staff=).+$/gim,
  /^(login=).+$/gim,
  /^(user=).+$/gim,
] as const;

export const AI_PROMPT_ANONYMIZATION_FREE_TEXT_PATTERNS: readonly AiPromptAnonymizationPattern[] = [
  {
    reason: "documentation_link",
    prefix: "LINK",
    regex: /https?:\/\/[^\s"'<>]+/gi,
  },
  {
    reason: "account_identity",
    prefix: "EMAIL",
    regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  },
  {
    reason: "phone_number",
    prefix: "PHONE",
    regex: /(?<!\d)\+?\d[\d\s().-]{7,}\d(?!\d)/g,
  },
  {
    reason: "authentication_value",
    prefix: "SECRET",
    regex:
      /\b(?:cookie|session|sessionid|csrf|xsrf|auth|authorization|oauth|token|secret|password|passwd|api[_-]?key)\s*[:=]\s*(?:(?:Bearer|OAuth|ApiKey|Basic)\s+)?[^\s,;]+/gi,
  },
  {
    reason: "secret_like_value",
    prefix: "SECRET",
    regex:
      /\b(?:Bearer|OAuth|ApiKey|Basic)\s+[A-Za-z0-9._~+/=-]{8,}\b/gi,
  },
  {
    reason: "staff_identity",
    prefix: "ACCOUNT",
    regex: /@[a-z][a-z0-9_.-]{2,}\b/gi,
  },
  {
    reason: "person_name",
    prefix: "PERSON",
    regex:
      /(?<![\p{L}])\p{Lu}\p{Ll}{1,30}(?:\s+\p{Lu}\p{Ll}{1,30}){1,2}(?![\p{L}])/gu,
  },
  {
    reason: "tracker_identity",
    prefix: "TASK",
    regex: /\b[A-Z][A-Z0-9_]{1,15}-\d{1,10}\b/g,
  },
  {
    reason: "business_context_text",
    prefix: "TERM",
    regex: /(?<!\[)\b[A-Z][A-Z0-9_]{6,}\b(?!\])/g,
  },
  {
    reason: "network_identity",
    prefix: "HOST",
    regex: /\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?){2,}\b/gi,
  },
  {
    reason: "long_business_identifier",
    prefix: "ID",
    regex: /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi,
  },
  {
    reason: "long_business_identifier",
    prefix: "ID",
    regex: /\b\d{6,}\b/g,
  },
];

export const AI_PROMPT_ANONYMIZED_CONTEXT_TEXT =
  "[ANONYMIZED_NDA_TEXT: source text was withheld from the external model]";

export const AI_PROMPT_ANONYMIZED_METADATA_VALUE =
  "[ANONYMIZED_NDA_METADATA]";
