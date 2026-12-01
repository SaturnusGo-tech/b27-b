import { z } from "zod";

const generatedTestCaseCustomFieldsSchema = z
  .object({
    productGroup: z.string().trim().min(1).max(160).nullable().default(null),
    product: z.string().trim().min(1).max(160).nullable().default(null),
    regression: z.boolean().nullable().default(null),
  })
  .strict()
  .default({ productGroup: null, product: null, regression: null });

const generatedTestCaseTraceSchema = z
  .object({
    sourceIds: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
    evidenceIds: z.array(z.string().trim().min(1).max(220)).max(30).default([]),
    reviewRefs: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
    qaFocusRefs: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
    coverageItemIds: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
    tmsKnowledgeExampleIds: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  })
  .strict();

const generatedTestCaseStepSchema = z
  .object({
    action: z.string().trim().min(1).max(2_000),
    expectedResult: z.string().trim().min(1).max(2_000),
  })
  .strict();

export const generatedTestCaseSchema = z
  .object({
    id: z.string().trim().regex(/^TC-[A-Z0-9][A-Z0-9-]{1,80}$/),
    title: z.string().trim().min(1).max(500),
    objective: z.string().trim().min(1).max(3_000),
    actor: z.string().trim().min(1).max(400).default("QA-инженер или роль пользователя из источника"),
    entryPoint: z.string().trim().min(1).max(600).default("Точка входа указана в шагах и источниках"),
    testData: z.array(z.string().trim().min(1).max(1_000)).max(20).default([]),
    preconditions: z.array(z.string().trim().min(1).max(1_500)).min(1).max(30),
    steps: z.array(generatedTestCaseStepSchema).min(1).max(60),
    coverageReason: z.string().trim().min(1).max(2_000).default("Кейс покрывает риск или сценарий из источников Sova."),
    priority: z.enum(["low", "medium", "high", "critical"]),
    testType: z.enum([
      "functional",
      "negative",
      "integration",
      "regression",
      "boundary",
    ]),
    customFields: generatedTestCaseCustomFieldsSchema,
    sourceIds: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
    trace: generatedTestCaseTraceSchema,
  })
  .strict();

export const testCasesArtifactSchema = z
  .object({
    cases: z.array(generatedTestCaseSchema).min(1).max(300),
  })
  .strict();

export const testCasesJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["cases"],
  properties: {
    cases: {
      type: "array",
      minItems: 1,
      maxItems: 300,
      items: { $ref: "#/$defs/testCase" },
    },
  },
  $defs: {
    customFields: {
      type: "object",
      additionalProperties: false,
      required: ["productGroup", "product", "regression"],
      properties: {
        productGroup: { type: ["string", "null"] },
        product: { type: ["string", "null"] },
        regression: { type: ["boolean", "null"] },
      },
    },
    step: {
      type: "object",
      additionalProperties: false,
      required: ["action", "expectedResult"],
      properties: {
        action: { type: "string" },
        expectedResult: { type: "string" },
      },
    },
    trace: {
      type: "object",
      additionalProperties: false,
      required: [
        "sourceIds",
        "evidenceIds",
        "reviewRefs",
        "qaFocusRefs",
        "coverageItemIds",
        "tmsKnowledgeExampleIds",
      ],
      properties: {
        sourceIds: {
          type: "array",
          maxItems: 20,
          items: { type: "string" },
        },
        evidenceIds: {
          type: "array",
          maxItems: 30,
          items: { type: "string" },
        },
        reviewRefs: {
          type: "array",
          maxItems: 20,
          items: { type: "string" },
        },
        qaFocusRefs: {
          type: "array",
          maxItems: 20,
          items: { type: "string" },
        },
        coverageItemIds: {
          type: "array",
          maxItems: 20,
          items: { type: "string" },
        },
        tmsKnowledgeExampleIds: {
          type: "array",
          maxItems: 20,
          items: { type: "string" },
        },
      },
    },
    testCase: {
      type: "object",
      additionalProperties: false,
      required: [
        "id",
        "title",
        "objective",
        "actor",
        "entryPoint",
        "testData",
        "preconditions",
        "steps",
        "coverageReason",
        "priority",
        "testType",
        "customFields",
        "sourceIds",
        "trace",
      ],
      properties: {
        id: {
          type: "string",
          pattern: "^TC-[A-Z0-9][A-Z0-9-]{1,80}$",
        },
        title: { type: "string" },
        objective: { type: "string" },
        actor: { type: "string" },
        entryPoint: { type: "string" },
        testData: {
          type: "array",
          maxItems: 20,
          items: { type: "string" },
        },
        preconditions: {
          type: "array",
          minItems: 1,
          maxItems: 30,
          items: { type: "string" },
        },
        steps: {
          type: "array",
          minItems: 1,
          maxItems: 60,
          items: { $ref: "#/$defs/step" },
        },
        coverageReason: { type: "string" },
        priority: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
        },
        testType: {
          type: "string",
          enum: [
            "functional",
            "negative",
            "integration",
            "regression",
            "boundary",
          ],
        },
        customFields: { $ref: "#/$defs/customFields" },
        sourceIds: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          items: { type: "string" },
        },
        trace: { $ref: "#/$defs/trace" },
      },
    },
  },
} as const;
