import { z } from "zod";

const idSchema = z.string().trim().min(1).max(220);
const textSchema = (max: number) => z.string().trim().min(1).max(max);

const focusLinksSchema = {
  linkedFindingIds: z.array(idSchema).max(8).default([]),
  linkedQuestionIds: z.array(idSchema).max(8).default([]),
  evidenceIds: z.array(idSchema).min(1).max(12),
} as const;

const qaStartHereItemSchema = z
  .object({
    title: textSchema(240),
    whyFirst: textSchema(1_000),
    concreteAction: textSchema(1_000),
    ...focusLinksSchema,
  })
  .strict();

const testDesignFocusItemSchema = z
  .object({
    area: textSchema(240),
    scenariosToCover: z.array(textSchema(400)).min(1).max(8),
    riskIfSkipped: textSchema(1_000),
    ...focusLinksSchema,
  })
  .strict();

const clarificationBlockerItemSchema = z
  .object({
    question: textSchema(500),
    blockedTestingDecision: textSchema(1_000),
    ownerHint: z.enum([
      "pm",
      "analyst",
      "design",
      "backend",
      "mobile",
      "qa",
      "unknown",
    ]),
    ...focusLinksSchema,
  })
  .strict();

const releaseRiskFocusItemSchema = z
  .object({
    risk: textSchema(500),
    releaseImpact: textSchema(1_000),
    mitigationBeforeTesting: textSchema(1_000),
    ...focusLinksSchema,
  })
  .strict();

export const requirementsReviewQaFocusSchema = z
  .object({
    summary: textSchema(1_200),
    qaStartHere: z.array(qaStartHereItemSchema).max(5),
    testDesignFocus: z.array(testDesignFocusItemSchema).max(5),
    clarificationBlockers: z.array(clarificationBlockerItemSchema).max(5),
    releaseRiskFocus: z.array(releaseRiskFocusItemSchema).max(5),
  })
  .strict();

export const requirementsReviewQaFocusJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "summary",
    "qaStartHere",
    "testDesignFocus",
    "clarificationBlockers",
    "releaseRiskFocus",
  ],
  properties: {
    summary: { type: "string" },
    qaStartHere: {
      type: "array",
      maxItems: 5,
      items: { $ref: "#/$defs/qaStartHereItem" },
    },
    testDesignFocus: {
      type: "array",
      maxItems: 5,
      items: { $ref: "#/$defs/testDesignFocusItem" },
    },
    clarificationBlockers: {
      type: "array",
      maxItems: 5,
      items: { $ref: "#/$defs/clarificationBlockerItem" },
    },
    releaseRiskFocus: {
      type: "array",
      maxItems: 5,
      items: { $ref: "#/$defs/releaseRiskFocusItem" },
    },
  },
  $defs: {
    linkedIdArray: {
      type: "array",
      maxItems: 8,
      items: { type: "string" },
    },
    evidenceIdArray: {
      type: "array",
      minItems: 1,
      maxItems: 12,
      items: { type: "string" },
    },
    qaStartHereItem: {
      type: "object",
      additionalProperties: false,
      required: [
        "title",
        "whyFirst",
        "concreteAction",
        "linkedFindingIds",
        "linkedQuestionIds",
        "evidenceIds",
      ],
      properties: {
        title: { type: "string" },
        whyFirst: { type: "string" },
        concreteAction: { type: "string" },
        linkedFindingIds: { $ref: "#/$defs/linkedIdArray" },
        linkedQuestionIds: { $ref: "#/$defs/linkedIdArray" },
        evidenceIds: { $ref: "#/$defs/evidenceIdArray" },
      },
    },
    testDesignFocusItem: {
      type: "object",
      additionalProperties: false,
      required: [
        "area",
        "scenariosToCover",
        "riskIfSkipped",
        "linkedFindingIds",
        "linkedQuestionIds",
        "evidenceIds",
      ],
      properties: {
        area: { type: "string" },
        scenariosToCover: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: { type: "string" },
        },
        riskIfSkipped: { type: "string" },
        linkedFindingIds: { $ref: "#/$defs/linkedIdArray" },
        linkedQuestionIds: { $ref: "#/$defs/linkedIdArray" },
        evidenceIds: { $ref: "#/$defs/evidenceIdArray" },
      },
    },
    clarificationBlockerItem: {
      type: "object",
      additionalProperties: false,
      required: [
        "question",
        "blockedTestingDecision",
        "ownerHint",
        "linkedFindingIds",
        "linkedQuestionIds",
        "evidenceIds",
      ],
      properties: {
        question: { type: "string" },
        blockedTestingDecision: { type: "string" },
        ownerHint: {
          type: "string",
          enum: [
            "pm",
            "analyst",
            "design",
            "backend",
            "mobile",
            "qa",
            "unknown",
          ],
        },
        linkedFindingIds: { $ref: "#/$defs/linkedIdArray" },
        linkedQuestionIds: { $ref: "#/$defs/linkedIdArray" },
        evidenceIds: { $ref: "#/$defs/evidenceIdArray" },
      },
    },
    releaseRiskFocusItem: {
      type: "object",
      additionalProperties: false,
      required: [
        "risk",
        "releaseImpact",
        "mitigationBeforeTesting",
        "linkedFindingIds",
        "linkedQuestionIds",
        "evidenceIds",
      ],
      properties: {
        risk: { type: "string" },
        releaseImpact: { type: "string" },
        mitigationBeforeTesting: { type: "string" },
        linkedFindingIds: { $ref: "#/$defs/linkedIdArray" },
        linkedQuestionIds: { $ref: "#/$defs/linkedIdArray" },
        evidenceIds: { $ref: "#/$defs/evidenceIdArray" },
      },
    },
  },
} as const;
