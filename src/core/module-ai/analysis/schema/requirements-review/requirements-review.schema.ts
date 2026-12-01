import { z } from "zod";

const severitySchema = z.enum(["low", "medium", "high", "critical"]);

const evidenceClaimSchema = z
  .object({
    evidenceId: z.string().trim().min(1).max(160),
  })
  .strict();

const taskSummarySchema = z
  .object({
    title: z.string().trim().min(1).max(240),
    goal: z.string().trim().min(1).max(1_200),
    scope: z.array(z.string().trim().min(1).max(320)).min(1),
    actors: z.array(z.string().trim().min(1).max(180)),
    systems: z.array(z.string().trim().min(1).max(180)),
    qaFocus: z.array(z.string().trim().min(1).max(320)).min(1),
    coverage: z.string().trim().min(1).max(1_200),
  })
  .strict();

export const requirementsFindingSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    description: z.string().trim().min(1).max(4_000),
    impact: z.string().trim().min(1).max(2_000),
    action: z.string().trim().min(1).max(2_000),
    severity: severitySchema,
    evidence: z.array(evidenceClaimSchema).min(1).max(12),
  })
  .strict();


export const requirementsReviewChunkFindingSchema = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    issue: z.string().trim().min(1).max(4_000),
    impact: z.string().trim().min(1).max(2_000),
    action: z.string().trim().min(1).max(2_000),
    severity: severitySchema,
    evidence: z.array(evidenceClaimSchema).min(1).max(12),
  })
  .strict();

export const requirementsQuestionSchema = z
  .object({
    question: z.string().trim().min(1).max(1_000),
    rationale: z.string().trim().min(1).max(3_000),
    evidence: z.array(evidenceClaimSchema).min(1).max(12),
  })
  .strict();

export const requirementsReviewChunkSchema = z
  .object({
    risks: z.array(requirementsReviewChunkFindingSchema).max(20),
    ambiguities: z.array(requirementsReviewChunkFindingSchema).max(20),
    contradictions: z.array(requirementsReviewChunkFindingSchema).max(20),
    gaps: z.array(requirementsReviewChunkFindingSchema).max(20),
    dependencies: z.array(requirementsReviewChunkFindingSchema).max(20),
    nonTestableAreas: z.array(requirementsReviewChunkFindingSchema).max(20),
    criticalChecks: z.array(requirementsReviewChunkFindingSchema).max(20),
    questions: z.array(requirementsQuestionSchema).max(60),
  })
  .strict();

export const requirementsReviewChunkJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "risks",
    "ambiguities",
    "contradictions",
    "gaps",
    "dependencies",
    "nonTestableAreas",
    "criticalChecks",
    "questions",
  ],
  properties: {
    risks: { type: "array", maxItems: 20, items: { $ref: "#/$defs/finding" } },
    ambiguities: { type: "array", maxItems: 20, items: { $ref: "#/$defs/finding" } },
    contradictions: { type: "array", maxItems: 20, items: { $ref: "#/$defs/finding" } },
    gaps: { type: "array", maxItems: 20, items: { $ref: "#/$defs/finding" } },
    dependencies: { type: "array", maxItems: 20, items: { $ref: "#/$defs/finding" } },
    nonTestableAreas: { type: "array", maxItems: 20, items: { $ref: "#/$defs/finding" } },
    criticalChecks: { type: "array", maxItems: 20, items: { $ref: "#/$defs/finding" } },
    questions: { type: "array", maxItems: 60, items: { $ref: "#/$defs/question" } },
  },
  $defs: {
    evidence: {
      type: "object",
      additionalProperties: false,
      required: ["evidenceId"],
      properties: {
        evidenceId: { type: "string" },
      },
    },
    finding: {
      type: "object",
      additionalProperties: false,
      required: ["issue", "impact", "action", "severity", "evidence"],
      properties: {
        title: { type: "string" },
        issue: { type: "string" },
        impact: { type: "string" },
        action: { type: "string" },
        severity: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
        },
        evidence: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: { $ref: "#/$defs/evidence" },
        },
      },
    },
    question: {
      type: "object",
      additionalProperties: false,
      required: ["question", "rationale", "evidence"],
      properties: {
        question: { type: "string" },
        rationale: { type: "string" },
        evidence: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: { $ref: "#/$defs/evidence" },
        },
      },
    },
  },
} as const;

export const requirementsReviewSchema = z
  .object({
    taskSummary: taskSummarySchema,
    executiveSummary: z.string().trim().min(1).max(8_000),
    risks: z.array(requirementsFindingSchema).max(40),
    ambiguities: z.array(requirementsFindingSchema).max(40),
    contradictions: z.array(requirementsFindingSchema).max(40),
    gaps: z.array(requirementsFindingSchema).max(40),
    dependencies: z.array(requirementsFindingSchema).max(40),
    nonTestableAreas: z.array(requirementsFindingSchema).max(40),
    criticalChecks: z.array(requirementsFindingSchema).max(60),
    questions: z.array(requirementsQuestionSchema).max(60),
    reviewAnalyticsFocus: z
      .object({
        title: z.string().trim().min(1).max(240),
        subtitle: z.string().trim().min(1).max(1_000),
        fieldLabels: z
          .object({
            summary: z.string().trim().min(1).max(80),
            nextAction: z.string().trim().min(1).max(80),
            owner: z.string().trim().min(1).max(80),
            decisionQuestion: z.string().trim().min(1).max(80),
            qaFocus: z.string().trim().min(1).max(80),
            pmAnalystFocus: z.string().trim().min(1).max(80),
            businessImpact: z.string().trim().min(1).max(80),
            unlocks: z.string().trim().min(1).max(80),
            sourceIssues: z.string().trim().min(1).max(80),
            preventedFailure: z.string().trim().min(1).max(80),
            evidence: z.string().trim().min(1).max(80),
          })
          .strict(),
        groups: z
          .array(
            z
              .object({
                id: z.string().trim().min(1).max(160),
                title: z.string().trim().min(1).max(240),
                subtitle: z.string().trim().min(1).max(1_000),
                items: z
                  .array(
                    z
                      .object({
                        id: z.string().trim().min(1).max(180),
                        title: z.string().trim().min(1).max(300),
                        priority: severitySchema,
                        priorityLabel: z.string().trim().min(1).max(80),
                        riskZones: z.array(z.string().trim().min(1).max(80)).max(8),
                        summary: z.string().trim().min(1).max(1_200),
                        nextAction: z.string().trim().min(1).max(1_200),
                        owner: z.string().trim().min(1).max(120),
                        decisionQuestion: z.string().trim().min(1).max(1_000).optional(),
                        qaFocus: z.string().trim().min(1).max(1_200),
                        pmAnalystFocus: z.string().trim().min(1).max(1_200),
                        businessImpact: z.string().trim().min(1).max(1_200),
                        preventedFailure: z.string().trim().min(1).max(1_200),
                        unlocks: z.array(z.string().trim().min(1).max(240)).max(8),
                        sourceIssueIds: z.array(z.string().trim().min(1).max(220)).max(12),
                        sourceIssueTitles: z.array(z.string().trim().min(1).max(300)).max(12),
                        evidence: z
                          .array(
                            z
                              .object({
                                sourceId: z.string().trim().min(1).max(240),
                                label: z.string().trim().min(1).max(240),
                                quote: z.string().trim().max(1_000).optional(),
                                url: z.string().trim().max(2_000).optional(),
                              })
                              .strict(),
                          )
                          .max(8),
                      })
                      .strict(),
                  )
                  .max(8),
              })
              .strict(),
          )
          .max(8),
      })
      .strict()
      .nullable()
      .optional(),
  })
  .strict();

export const requirementsReviewJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "taskSummary",
    "executiveSummary",
    "risks",
    "ambiguities",
    "contradictions",
    "gaps",
    "dependencies",
    "nonTestableAreas",
    "criticalChecks",
    "questions",
  ],
  properties: {
    taskSummary: { $ref: "#/$defs/taskSummary" },
    executiveSummary: { type: "string" },
    risks: { type: "array", maxItems: 40, items: { $ref: "#/$defs/finding" } },
    ambiguities: { type: "array", maxItems: 40, items: { $ref: "#/$defs/finding" } },
    contradictions: { type: "array", maxItems: 40, items: { $ref: "#/$defs/finding" } },
    gaps: { type: "array", maxItems: 40, items: { $ref: "#/$defs/finding" } },
    dependencies: { type: "array", maxItems: 40, items: { $ref: "#/$defs/finding" } },
    nonTestableAreas: { type: "array", maxItems: 40, items: { $ref: "#/$defs/finding" } },
    criticalChecks: { type: "array", maxItems: 60, items: { $ref: "#/$defs/finding" } },
    questions: { type: "array", maxItems: 60, items: { $ref: "#/$defs/question" } },
    reviewAnalyticsFocus: {
      anyOf: [
        { $ref: "#/$defs/reviewAnalyticsFocus" },
        { type: "null" },
      ],
    },
  },
  $defs: {
    taskSummary: {
      type: "object",
      additionalProperties: false,
      required: ["title", "goal", "scope", "actors", "systems", "qaFocus", "coverage"],
      properties: {
        title: { type: "string" },
        goal: { type: "string" },
        scope: {
          type: "array",
          minItems: 1,
          items: { type: "string" },
        },
        actors: {
          type: "array",
          items: { type: "string" },
        },
        systems: {
          type: "array",
          items: { type: "string" },
        },
        qaFocus: {
          type: "array",
          minItems: 1,
          items: { type: "string" },
        },
        coverage: { type: "string" },
      },
    },
    evidence: {
      type: "object",
      additionalProperties: false,
      required: ["evidenceId"],
      properties: {
        evidenceId: { type: "string" },
      },
    },
    finding: {
      type: "object",
      additionalProperties: false,
      required: ["issue", "impact", "action", "severity", "evidence"],
      properties: {
        title: { type: "string" },
        issue: { type: "string" },
        impact: { type: "string" },
        action: { type: "string" },
        severity: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
        },
        evidence: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: { $ref: "#/$defs/evidence" },
        },
      },
    },
    reviewAnalyticsFocus: {
      type: "object",
      additionalProperties: false,
      required: ["title", "subtitle", "fieldLabels", "groups"],
      properties: {
        title: { type: "string" },
        subtitle: { type: "string" },
        fieldLabels: {
          type: "object",
          additionalProperties: false,
          required: [
            "summary",
            "nextAction",
            "owner",
            "decisionQuestion",
            "qaFocus",
            "pmAnalystFocus",
            "businessImpact",
            "unlocks",
            "sourceIssues",
            "preventedFailure",
            "evidence",
          ],
          properties: {
            summary: { type: "string" },
            nextAction: { type: "string" },
            owner: { type: "string" },
            decisionQuestion: { type: "string" },
            qaFocus: { type: "string" },
            pmAnalystFocus: { type: "string" },
            businessImpact: { type: "string" },
            unlocks: { type: "string" },
            sourceIssues: { type: "string" },
            preventedFailure: { type: "string" },
            evidence: { type: "string" },
          },
        },
        groups: {
          type: "array",
          maxItems: 8,
          items: { $ref: "#/$defs/reviewAnalyticsFocusGroup" },
        },
      },
    },
    reviewAnalyticsFocusGroup: {
      type: "object",
      additionalProperties: false,
      required: ["id", "title", "subtitle", "items"],
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        subtitle: { type: "string" },
        items: {
          type: "array",
          maxItems: 8,
          items: { $ref: "#/$defs/reviewAnalyticsFocusItem" },
        },
      },
    },
    reviewAnalyticsFocusItem: {
      type: "object",
      additionalProperties: false,
      required: [
        "id",
        "title",
        "priority",
        "priorityLabel",
        "riskZones",
        "summary",
        "nextAction",
        "owner",
        "qaFocus",
        "pmAnalystFocus",
        "businessImpact",
        "preventedFailure",
        "unlocks",
        "sourceIssueIds",
        "sourceIssueTitles",
        "evidence",
      ],
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        priority: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
        },
        priorityLabel: { type: "string" },
        riskZones: {
          type: "array",
          maxItems: 8,
          items: { type: "string" },
        },
        summary: { type: "string" },
        nextAction: { type: "string" },
        owner: { type: "string" },
        decisionQuestion: { type: "string" },
        qaFocus: { type: "string" },
        pmAnalystFocus: { type: "string" },
        businessImpact: { type: "string" },
        preventedFailure: { type: "string" },
        unlocks: {
          type: "array",
          maxItems: 8,
          items: { type: "string" },
        },
        sourceIssueIds: {
          type: "array",
          maxItems: 12,
          items: { type: "string" },
        },
        sourceIssueTitles: {
          type: "array",
          maxItems: 12,
          items: { type: "string" },
        },
        evidence: {
          type: "array",
          maxItems: 8,
          items: { $ref: "#/$defs/reviewAnalyticsFocusEvidence" },
        },
      },
    },
    reviewAnalyticsFocusEvidence: {
      type: "object",
      additionalProperties: false,
      required: ["sourceId", "label"],
      properties: {
        sourceId: { type: "string" },
        label: { type: "string" },
        quote: { type: "string" },
        url: { type: "string" },
      },
    },
    question: {
      type: "object",
      additionalProperties: false,
      required: ["question", "rationale", "evidence"],
      properties: {
        question: { type: "string" },
        rationale: { type: "string" },
        evidence: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: { $ref: "#/$defs/evidence" },
        },
      },
    },
  },
} as const;
