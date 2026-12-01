import { Injectable, Optional } from "@nestjs/common";
import { createHash } from "node:crypto";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AiOutputError } from "../../../../../shared/errors/exceptions/ai-output/ai-output.error";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { AnalysisTemplatePromptContext } from "../../../templates/types/analysis-template-topology/analysis-template-topology.types";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import { AnalysisProblemRegistryService } from "../../../diagnostics/services/analysis-problem-registry/analysis-problem-registry.service";
import {
  SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
  SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
  SOURCE_CONTEXT_WARNING_MESSAGE_OVERSIZED_SOURCE_DEGRADED,
} from "../../../context/constants/source-context/source-context.constants";
import { SourceContextFormatterService } from "../../../context/services/source-context-formatter/source-context-formatter.service";
import type { AiModelSelection } from "../../types/ai-model-selection/ai-model-selection.types";
import type {
  AiArtifactOrchestrationRuntime,
  AiArtifactSourceLedger,
  AiChunkManifestEntry,
  AiCoverageMapEntry,
} from "../../types/ai-orchestration/ai-orchestration.types";
import { AI_EXTERNAL_AUTO_MODEL_ID } from "../../constants/ai-model-selection/ai-model-selection.constants";
import {
  buildRequirementsReviewChunkPrompt,
  buildRequirementsReviewPrompt,
} from "../../prompt/requirements-review/requirements-review.prompt";
import {
  requirementsReviewChunkJsonSchema,
  requirementsReviewChunkSchema,
  requirementsReviewJsonSchema,
  requirementsReviewSchema,
} from "../../schema/requirements-review/requirements-review.schema";
import type {
  RequirementsFinding,
  RequirementsFindingDraft,
  RequirementsQuestion,
  RequirementsQuestionDraft,
  RequirementsReviewArtifact,
  RequirementsReviewChunkDraftArtifact,
  RequirementsReviewChunkFindingDraft,
  RequirementsReviewDraftArtifact,
  RequirementsReviewFindingSection,
  RequirementsReviewGenerationResult,
  RequirementsTaskSummary,
} from "../../types/requirements-review/requirements-review.types";
import { AiChatCompletionsClient } from "../ai-chat-completions/ai-chat-completions.client";
import { AiChunkOrchestratorService } from "../ai-chunk-orchestrator/ai-chunk-orchestrator.service";
import { AiCompletionTargetResolverService } from "../ai-completion-target-resolver/ai-completion-target-resolver.service";
import { AiExternalAcceptanceService } from "../ai-external-acceptance/ai-external-acceptance.service";
import { RequirementsReviewMergeService } from "../requirements-review-merge/requirements-review-merge.service";
import { RequirementsReviewSemanticValidatorService } from "../requirements-review-semantic-validator/requirements-review-semantic-validator.service";
import { ReviewAnalyticsFocusService } from "../review-analytics-focus/review-analytics-focus.service";
import { RequirementsReviewQaFocusGeneratorService } from "../requirements-review-qa-focus-generator/requirements-review-qa-focus-generator.service";
import { RequirementsReviewPreflightGuard } from "./preflight/requirements-review-preflight.guard";

const DEFAULT_MODEL_SELECTION: AiModelSelection = {
  mode: "external",
  modelId: AI_EXTERNAL_AUTO_MODEL_ID,
};

const REQUIREMENTS_REVIEW_FINDING_SECTIONS = [
  "risks",
  "ambiguities",
  "contradictions",
  "gaps",
  "dependencies",
  "nonTestableAreas",
  "criticalChecks",
] as const;

type RequirementsReviewDensityBudget = Readonly<{
  mode: "single" | "chunk";
  sourceCount: number;
  evidenceSegmentsCount: number;
  softMaxFindings: number;
  questionsSoftMax: number;
}>;

type RequirementsReviewFindingBudgetConfig = Readonly<{
  maxFindings: number;
  maxFindingsPerChunk: number;
}>;

type AcceptanceQuestionSignalProfile = Readonly<{
  bucketCount: number;
  uncertaintySignals: number;
}>;

const DEFAULT_REQUIREMENTS_REVIEW_FINDING_BUDGET: RequirementsReviewFindingBudgetConfig =
  {
    maxFindings: 48,
    maxFindingsPerChunk: 12,
  };

const REQUIREMENTS_REVIEW_SCHEMA_SECTION_KEYS: readonly RequirementsReviewFindingSection[] =
  [
    "risks",
    "ambiguities",
    "contradictions",
    "gaps",
    "dependencies",
    "nonTestableAreas",
    "criticalChecks",
  ] as const;

type UnknownRecord = Record<string, unknown>;

type ChunkFindingRejectReason =
  | "not_object_or_text"
  | "missing_title"
  | "missing_description"
  | "missing_issue"
  | "missing_impact"
  | "missing_action"
  | "missing_severity"
  | "missing_evidence";

type NormalizedFindingResult = Readonly<{
  finding: UnknownRecord | null;
  rejectReason: ChunkFindingRejectReason | null;
}>;

export type RequirementsReviewQaFocusProgressEvent = Readonly<{
  status: "started" | "completed" | "skipped";
  acceptedItemsCount: number;
  focusItemsCount?: number;
  selectionMode?: "llm" | "existing" | "unavailable";
  reason?: string;
}>;

export type RequirementsReviewQaFocusProgressHook = (
  event: RequirementsReviewQaFocusProgressEvent,
) => Promise<void>;

@Injectable()
export class RequirementsReviewGeneratorService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly client: AiChatCompletionsClient,
    private readonly orchestrator: AiChunkOrchestratorService,
    private readonly targetResolver: AiCompletionTargetResolverService,
    private readonly externalAcceptance: AiExternalAcceptanceService,
    private readonly mergeService: RequirementsReviewMergeService,
    private readonly semanticValidator: RequirementsReviewSemanticValidatorService,
    private readonly reviewAnalyticsFocus: ReviewAnalyticsFocusService,
    private readonly preflight: RequirementsReviewPreflightGuard,
    private readonly formatter: SourceContextFormatterService,
    private readonly logger: StructuredLoggerService,
    @Optional()
    private readonly qaFocusGenerator?: RequirementsReviewQaFocusGeneratorService,
    @Optional()
    private readonly problems?: AnalysisProblemRegistryService,
  ) {}

  async generate(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection = DEFAULT_MODEL_SELECTION,
  ): Promise<RequirementsReviewArtifact> {
    const result = await this.generateWithAudit(
      context,
      promptContext,
      modelSelection,
    );
    return result.artifact;
  }

  async generateWithAudit(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection = DEFAULT_MODEL_SELECTION,
    orchestrationRuntime?: AiArtifactOrchestrationRuntime<RequirementsReviewGenerationResult> | null,
    qaFocusProgress?: RequirementsReviewQaFocusProgressHook,
  ): Promise<RequirementsReviewGenerationResult> {
    this.preflight.assertGroundedEvidenceExists(context);

    return this.generateOnce(
      context,
      promptContext,
      modelSelection,
      orchestrationRuntime,
      qaFocusProgress,
    );
  }

  private async generateOnce(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    orchestrationRuntime?: AiArtifactOrchestrationRuntime<RequirementsReviewGenerationResult> | null,
    qaFocusProgress?: RequirementsReviewQaFocusProgressHook,
  ): Promise<RequirementsReviewGenerationResult> {
    const contexts = this.resolveGenerationContexts(context);

    const primaryResult =
      contexts.length > 1
        ? await this.generateChunked(
            context,
            contexts,
            promptContext,
            modelSelection,
            orchestrationRuntime,
          )
        : await this.generateSingleContextOnce(
            contexts[0] ?? context,
            promptContext,
            modelSelection,
          );

    const acceptedResult = await this.applyFinalAcceptance(
      primaryResult,
      context,
      modelSelection,
    );

    const qaFocusedResult = await this.applyLlmReviewAnalyticsFocus(
      acceptedResult,
      promptContext.language,
      modelSelection,
      qaFocusProgress,
    );

    return this.withReviewAnalyticsFocus(qaFocusedResult);
  }

  private async generateChunked(
    fullContext: SourceContext,
    contexts: readonly SourceContext[],
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    orchestrationRuntime?: AiArtifactOrchestrationRuntime<RequirementsReviewGenerationResult> | null,
  ): Promise<RequirementsReviewGenerationResult> {
    const results: RequirementsReviewGenerationResult[] = [];

    this.logger.info(
      "Requirements review generation switched to chunked mode",
      {
        module: "core/module-ai/analysis",
        operation: "requirements_review_chunked_generation",
        chunksCount: contexts.length,
        chunkSourceCounts: contexts.map((context) => ({
          trackerTasks: context.trackerTasks.length,
          documentationBindings: context.documentationBindings.length,
          evidenceSegments: context.evidenceSegments.length,
          aiContextChars: context.aiContextText.length,
        })),
      },
    );

    const orchestration = await this.orchestrator.execute({
      streamKind: "requirements_review",
      role: "requirements_review",
      schemaName: "requirements_review_chunk",
      modelSelection,
      chunks: contexts,
      describeChunk: (chunkContext) => ({
        sourceIds: chunkContext.sourceIndex.usedSourceIds,
        evidenceSegmentIds: chunkContext.evidenceSegments.map(
          (segment) => segment.evidenceId,
        ),
        aiContextChars: chunkContext.aiContextText.length,
        wasTruncated: this.hasTruncatedWarning(chunkContext),
        warnings: chunkContext.warnings.map((warning) => warning.code),
      }),
      operation: ({ chunk, chunkId, attemptModel }) =>
        this.generateChunkContextOnce(
          chunk,
          promptContext,
          modelSelection,
          chunkId,
          attemptModel,
        ),
      artifactRefs: (_result, index) => [
        `requirements-review-chunk-${index + 1}`,
      ],
      chunkFingerprint: (chunk) => this.contextFingerprint(chunk),
      executionPolicy: orchestrationRuntime?.executionPolicy ?? null,
      checkpoints: orchestrationRuntime?.checkpoints ?? null,
    });
    results.push(...orchestration.results);

    const artifact = this.mergeArtifacts(
      results.map((result) => result.artifact),
    );

    const artifactWithLedger = {
      ...artifact,
      executiveSummary: this.appendCoverageLedger(
        artifact.executiveSummary,
        orchestration.manifest,
      ),
    };

    return {
      artifact: this.withCoverageMetadata(
        artifactWithLedger,
        fullContext,
        orchestration.manifest,
      ),
      aiOutboundAuditTrail: results.flatMap(
        (result) => result.aiOutboundAuditTrail,
      ),
    };
  }

  private async generateSingleContextOnce(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    chunkId?: string,
    assignedModel?: string,
  ): Promise<RequirementsReviewGenerationResult> {
    const prompt = this.buildBudgetedRequirementsReviewPrompt(
      context,
      promptContext,
      Boolean(chunkId),
    );
    const request = {
      schemaName: "requirements_review",
      schema: requirementsReviewJsonSchema,
      prompt,
      modelSelection,
      metadata: {
        streamKind: "requirements_review",
        chunkId,
        artifactStreamId: "requirements_review",
        workflowNodeId: chunkId ?? "review",
      },
    } as const;
    const raw = assignedModel
      ? await this.client.createStructuredObjectWithTarget(
          request,
          this.targetResolver.createTargetForRole(
            "requirements_review",
            assignedModel,
          ),
        )
      : await this.client.createStructuredObjectWithAudit(request);
    let primary: RequirementsReviewArtifact;

    try {
      primary = this.parseAndValidate(raw.output, context);
    } catch (error) {
      if (this.canRecoverSingleScopeReview(error, context)) {
        try {
          const recovered = await this.generateSingleContextRecovery(
            context,
            promptContext,
            modelSelection,
            assignedModel,
          );
          return {
            artifact: this.withCoverageMetadata(recovered.artifact, context),
            aiOutboundAuditTrail: [
              ...(raw.outboundAudit ? [raw.outboundAudit] : []),
              ...recovered.aiOutboundAuditTrail,
            ],
          };
        } catch (recoveryError) {
          this.recordRequirementsReviewContextProblem({
            schemaName: "requirements_review_chunk",
            streamKind: "requirements_review",
            role: "requirements_review",
            model: assignedModel ?? modelSelection.modelId,
            chunkId: "single-scope-recovery",
          }, recoveryError);
          throw recoveryError;
        }
      }

      this.recordRequirementsReviewContextProblem({
        schemaName: request.schemaName,
        streamKind: "requirements_review",
        role: "requirements_review",
        model: assignedModel ?? modelSelection.modelId,
        chunkId: chunkId ?? null,
      }, error);
      throw error;
    }

    return {
      artifact: this.withCoverageMetadata(primary, context),
      aiOutboundAuditTrail: [...(raw.outboundAudit ? [raw.outboundAudit] : [])],
    };
  }

  private canRecoverSingleScopeReview(
    error: unknown,
    context: SourceContext,
  ): boolean {
    if (!this.isRequirementsReviewSchemaInvalid(error)) {
      return false;
    }

    const sourceCount = Math.max(
      context.sourceIndex.usedSourceIds.length,
      context.trackerTasks.length + context.documentationBindings.length,
    );

    return (
      sourceCount <= 3 &&
      context.evidenceSegments.length <= 80 &&
      context.aiContextText.length <= 40_000
    );
  }

  private async generateSingleContextRecovery(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    assignedModel?: string,
  ): Promise<RequirementsReviewGenerationResult> {
    const request = {
      schemaName: "requirements_review_chunk",
      schema: requirementsReviewChunkJsonSchema,
      prompt: [
        this.buildBudgetedRequirementsReviewChunkPrompt(context, promptContext),
        promptContext.language === "en"
          ? "SINGLE_SCOPE_RECOVERY_MODE: The previous full-review response did not match the strict contract. Use this simpler chunk contract. Empty finding arrays are valid. If the task has no grounded issue, return empty arrays and only useful grounded questions."
          : "SINGLE_SCOPE_RECOVERY_MODE: предыдущий full-review ответ не прошёл строгий contract. Используй этот более простой chunk contract. Пустые массивы findings валидны. Если в задаче нет доказанной проблемы, верни пустые массивы и только полезные grounded questions.",
      ].join("\n\n"),
      modelSelection,
      metadata: {
        streamKind: "requirements_review",
        chunkId: "single-scope-recovery",
        artifactStreamId: "requirements_review",
        workflowNodeId: "review-single-scope-recovery",
      },
    } as const;

    this.logger.warn("Requirements review single-scope recovery started", {
      module: "core/module-ai/analysis",
      operation: "requirements_review_single_scope_recovery",
      trackerTasks: context.trackerTasks.length,
      documentationBindings: context.documentationBindings.length,
      evidenceSegments: context.evidenceSegments.length,
      aiContextChars: context.aiContextText.length,
    });

    const raw = assignedModel
      ? await this.client.createStructuredObjectWithTarget(
          request,
          this.targetResolver.createTargetForRole(
            "requirements_review",
            assignedModel,
          ),
        )
      : await this.client.createStructuredObjectWithAudit(request);

    const artifact = this.parseAndValidateChunk(
      raw.output,
      context,
      "single-scope-recovery",
      promptContext.language,
    );
    const questionsPass = await this.generateSingleContextRecoveryQuestionsPass(
      context,
      promptContext,
      modelSelection,
      artifact,
      assignedModel,
    );
    const mergedArtifact = questionsPass
      ? this.mergeService.merge(
          artifact,
          this.questionOnlyArtifact(questionsPass.artifact),
        )
      : artifact;

    return {
      artifact: mergedArtifact,
      aiOutboundAuditTrail: [
        ...(raw.outboundAudit ? [raw.outboundAudit] : []),
        ...(questionsPass?.aiOutboundAuditTrail ?? []),
      ],
    };
  }

  private async generateSingleContextRecoveryQuestionsPass(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    primary: RequirementsReviewArtifact,
    assignedModel?: string,
  ): Promise<RequirementsReviewGenerationResult | null> {
    const questionFloor =
      this.resolveSingleScopeRecoveryQuestionFloor(context);

    if (questionFloor === 0 || primary.questions.length >= questionFloor) {
      return null;
    }

    const request = {
      schemaName: "requirements_review_chunk",
      schema: requirementsReviewChunkJsonSchema,
      prompt: this.buildSingleScopeRecoveryQuestionsPrompt(
        context,
        promptContext,
        primary.questions,
        questionFloor,
      ),
      modelSelection,
      metadata: {
        streamKind: "requirements_review",
        chunkId: "single-scope-recovery-questions",
        artifactStreamId: "requirements_review",
        workflowNodeId: "review-single-scope-recovery-questions",
      },
    } as const;

    this.logger.warn("Requirements review single-scope questions recovery started", {
      module: "core/module-ai/analysis",
      operation: "requirements_review_single_scope_questions_recovery",
      trackerTasks: context.trackerTasks.length,
      documentationBindings: context.documentationBindings.length,
      evidenceSegments: context.evidenceSegments.length,
      aiContextChars: context.aiContextText.length,
      currentQuestions: primary.questions.length,
      questionFloor,
    });

    const raw = assignedModel
      ? await this.client.createStructuredObjectWithTarget(
          request,
          this.targetResolver.createTargetForRole(
            "requirements_review",
            assignedModel,
          ),
        )
      : await this.client.createStructuredObjectWithAudit(request);
    const artifact = this.parseAndValidateChunk(
      raw.output,
      context,
      "single-scope-recovery-questions",
      promptContext.language,
    );

    return {
      artifact,
      aiOutboundAuditTrail: [...(raw.outboundAudit ? [raw.outboundAudit] : [])],
    };
  }

  private buildSingleScopeRecoveryQuestionsPrompt(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    existingQuestions: readonly RequirementsQuestion[],
    questionFloor: number,
  ): string {
    const existing = existingQuestions
      .map((question, index) => `${index + 1}. ${question.question}`)
      .join("\n");
    const basePrompt = this.buildBudgetedRequirementsReviewChunkPrompt(
      context,
      promptContext,
    );

    if (promptContext.language === "en") {
      return [
        basePrompt,
        "SINGLE_SCOPE_ACCEPTANCE_QUESTIONS_PASS:",
        `The first recovery pass returned ${existingQuestions.length} question(s), but the source context has several independent acceptance-decision axes. Run a second pass for missing open questions only.`,
        "Return empty findings arrays unless a question cannot be expressed as a question. Prefer questions over findings in this pass.",
        "Do not duplicate existing questions:",
        existing || "(none)",
        `Aim for at least ${questionFloor} and at most 8 total independent acceptance-blocking questions if the evidence supports them. Fewer is valid only when the source context does not support more.`,
        "Inspect these axes separately and do not merge unrelated decisions into one question: final UI/mechanic; CTA action and post-click result; audience, targeting and rollout boundaries; repeat display and state after first view; timing, counts, limits and duration; analytics/logging events and attributes; design/mockup/copy source of truth; integration, fallback, status and backend/client responsibility.",
        "Each question must change implementation, acceptance criteria, test design, analytics validation, rollout safety, or source-of-truth validation.",
        "Every question must cite evidenceId from NORMALIZED_SOURCE_CONTEXT. Do not invent product behavior.",
        "Return only JSON matching requirements_review_chunk schema.",
      ].join("\n\n");
    }

    return [
      basePrompt,
      "SINGLE_SCOPE_ACCEPTANCE_QUESTIONS_PASS:",
      `Первый recovery-pass вернул ${existingQuestions.length} вопрос(ов), но в контексте есть несколько независимых осей acceptance-решений. Сделай второй проход только по недостающим открытым вопросам.`,
      "Верни пустые массивы findings, если вопрос можно выразить как вопрос. В этом проходе предпочитай questions, а не findings.",
      "Не дублируй уже найденные вопросы:",
      existing || "(нет)",
      `Ориентир: минимум ${questionFloor} и максимум 8 независимых acceptance-blocking вопросов, если evidence это поддерживает. Меньше можно только если контекст реально не даёт больше оснований.`,
      "Проверь эти оси отдельно и не склеивай разные решения в один вопрос: финальный UI/механика; действие CTA и результат после нажатия; аудитория, таргетинг и границы rollout; повторный показ и состояние после первого просмотра; тайминги, количество, лимиты и длительность; аналитические события/логи и атрибуты; источник правды по макету/копирайту; интеграции, fallback, статусы и ответственность backend/client.",
      "Каждый вопрос должен менять реализацию, acceptance criteria, тест-дизайн, проверку аналитики, безопасность rollout или проверку source of truth.",
      "У каждого вопроса должен быть evidenceId из NORMALIZED_SOURCE_CONTEXT. Не выдумывай поведение продукта.",
      "Верни только JSON по schema requirements_review_chunk.",
    ].join("\n\n");
  }

  private resolveSingleScopeRecoveryQuestionFloor(context: SourceContext): number {
    const profile = this.acceptanceQuestionSignalProfile(context.aiContextText);

    if (profile.bucketCount >= 5 && profile.uncertaintySignals >= 2) {
      return 5;
    }

    if (profile.bucketCount >= 3 && profile.uncertaintySignals >= 1) {
      return 3;
    }

    return 0;
  }

  private acceptanceQuestionSignalProfile(
    text: string,
  ): AcceptanceQuestionSignalProfile {
    const normalized = text.toLocaleLowerCase("ru-RU");
    const buckets = [
      /сценари|поведен|логик|экран|форма|кнопк|закры|переход|сториз|story|баннер|модал|автостарт|показ/u,
      /кому|пользовател|жк|объект|сегмент|таргет|rollout|раскат|запуск|старт|окончан|всем/u,
      /повтор|однораз|состояни|просмотр|доступн|истори|исчез|оставаться/u,
      /секунд|слайд|длительн|лимит|количеств|период|срок/u,
      /аналитик|событ|логир|лог|метрик|дашборд|атрибут/u,
      /макет|дизайн|копирайт|текст|иллюстрац|иконк|визуал/u,
      /backend|бэкенд|client|клиент|api|интеграц|fallback|статус|crm|excel|psp|trust|atlas|sdk/u,
      /оплат|комисс|деньг|чек|сч[её]т|возврат|мерчант|плат[её]ж|данн/u,
    ];
    const bucketCount = buckets.filter((bucket) => bucket.test(normalized)).length;
    const uncertaintySignals = (
      normalized.match(
        /\?| или |либо|уточн|непонят|не ясно|неясно|не указан|не описан|зависит|неактуал|меня[ею]тся|должен ли|какой|какая|какие|что именно/gu,
      ) ?? []
    ).length;

    return { bucketCount, uncertaintySignals };
  }

  private questionOnlyArtifact(
    artifact: RequirementsReviewArtifact,
  ): RequirementsReviewArtifact {
    return {
      ...artifact,
      risks: [],
      ambiguities: [],
      contradictions: [],
      gaps: [],
      dependencies: [],
      nonTestableAreas: [],
      criticalChecks: [],
    };
  }

  private async generateChunkContextOnce(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    modelSelection: AiModelSelection,
    chunkId: string,
    assignedModel?: string,
  ): Promise<RequirementsReviewGenerationResult> {
    const request = {
      schemaName: "requirements_review_chunk",
      schema: requirementsReviewChunkJsonSchema,
      prompt: this.buildBudgetedRequirementsReviewChunkPrompt(
        context,
        promptContext,
      ),
      modelSelection,
      metadata: {
        streamKind: "requirements_review",
        chunkId,
        artifactStreamId: "requirements_review",
        workflowNodeId: chunkId,
      },
    } as const;
    const raw = assignedModel
      ? await this.client.createStructuredObjectWithTarget(
          request,
          this.targetResolver.createTargetForRole(
            "requirements_review",
            assignedModel,
          ),
        )
      : await this.client.createStructuredObjectWithAudit(request);
    const primary = this.parseAndValidateChunk(
      raw.output,
      context,
      chunkId,
      promptContext.language,
    );

    return {
      artifact: this.withCoverageMetadata(primary, context),
      aiOutboundAuditTrail: [...(raw.outboundAudit ? [raw.outboundAudit] : [])],
    };
  }

  private buildBudgetedRequirementsReviewPrompt(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
    chunked: boolean,
  ): string {
    const basePrompt = buildRequirementsReviewPrompt(context, promptContext);
    const budget = this.resolveReviewDensityBudget(context, chunked);
    return `${basePrompt}\n\n${this.buildReviewDensityContract(budget, promptContext.language)}`;
  }

  private buildBudgetedRequirementsReviewChunkPrompt(
    context: SourceContext,
    promptContext: AnalysisTemplatePromptContext,
  ): string {
    const basePrompt = buildRequirementsReviewChunkPrompt(
      context,
      promptContext,
    );
    const budget = this.resolveReviewDensityBudget(context, true);
    return `${basePrompt}\n\n${this.buildReviewDensityContract(budget, promptContext.language)}`;
  }

  private resolveReviewDensityBudget(
    context: SourceContext,
    chunked: boolean,
  ): RequirementsReviewDensityBudget {
    const sourceCount = Math.max(
      context.sourceIndex.usedSourceIds.length,
      context.trackerTasks.length + context.documentationBindings.length,
      1,
    );
    const evidenceSegmentsCount = context.evidenceSegments.length;
    const budget = this.requirementsReviewFindingBudget();
    const signalScaledSoftCap = this.reviewSignalEvidenceSoftCap(context);

    if (chunked) {
      return {
        mode: "chunk",
        sourceCount,
        evidenceSegmentsCount,
        softMaxFindings: this.clamp(
          Math.max(4, Math.ceil(sourceCount * 1.1), signalScaledSoftCap),
          4,
          budget.maxFindingsPerChunk,
        ),
        questionsSoftMax: 5,
      };
    }

    return {
      mode: "single",
      sourceCount,
      evidenceSegmentsCount,
      softMaxFindings: this.clamp(
        Math.max(8, Math.ceil(sourceCount * 1.25), signalScaledSoftCap),
        8,
        budget.maxFindings,
      ),
      questionsSoftMax: 16,
    };
  }

  private reviewSignalEvidenceSoftCap(context: SourceContext): number {
    const concreteEvidenceCount = context.evidenceSegments.filter(
      (segment) =>
        segment.evidenceKind !== "tracker_comment" &&
        segment.evidenceKind !== "tracker_history_signal",
    ).length;
    const commentEvidenceCount = Math.max(
      0,
      context.evidenceSegments.length - concreteEvidenceCount,
    );

    return Math.ceil(concreteEvidenceCount / 18 + commentEvidenceCount / 96);
  }

  private requirementsReviewFindingBudget(): RequirementsReviewFindingBudgetConfig {
    return {
      ...DEFAULT_REQUIREMENTS_REVIEW_FINDING_BUDGET,
      ...(this.config.requirementsReview.findingBudget ?? {}),
    };
  }

  private buildReviewDensityContract(
    budget: RequirementsReviewDensityBudget,
    language: string,
  ): string {
    const payload = JSON.stringify(budget);

    if (language === "en") {
      return [
        "REQUIREMENTS_REVIEW_DOMAIN_GATE_CONTRACT:",
        payload,
        `Return only findings that pass the requirements-review domain gate. There is no minimum number of findings for this ${budget.mode}.`,
        "If only 5 strong issues exist, return 5. If no strong issue exists, return empty finding arrays and keep only grounded questions.",
        `Use ${budget.softMaxFindings} as a soft upper cap for findings and ${budget.questionsSoftMax} as a soft upper cap for open questions; exceed it only for distinct high-impact requirement issues.`,
        "A finding must tell QA/PM what is wrong, why it matters, who must decide or verify it, what bad outcome is prevented, and which evidenceId proves it.",
        "The quality gate is inside this LLM answer: backend will not rewrite weak findings, infer impact/action, or replace duplicated copy. If the item does not pass, omit it.",
        "Use evidenceRole from NORMALIZED_SOURCE_CONTEXT as a classifier: requirement_source, clarification, design_mockup, discussion, known_defect, qa_logistics, example_data, history_signal, external_noise.",
        "Only requirement_source, clarification, and design_mockup can directly support a requirements-review finding. discussion/history_signal can support context only when paired with requirement evidence. known_defect, qa_logistics, example_data, and external_noise cannot create findings by themselves.",
        "Do not fill density with QA logistics: stand, revision, merge/revert, temporary 500 endpoint, deployment readiness and comments like 'ready to test' are not high/critical requirements-review issues unless they change product scope, acceptance criteria, money, security, data, regression risk, or testability of a user scenario.",
        "Use comments as evidence only when they clarify a requirement, change product behavior, add a dependency, prove a contradiction, expose money/data/security risk, or make a scenario untestable.",
        "This artifact is requirements review, not bug triage. Do not duplicate already reported implementation defects from comments, screenshots, VLM observations, logs, endpoint errors, bot replies, or current UI behavior unless the defect proves a missing/ambiguous/conflicting requirement or a concrete acceptance criterion that QA cannot verify.",
        "Treat screenshots and images as evidence only when they are clearly a mockup, expected state, acceptance example, or source of a requirement. Example images, app screenshots and VLM visual observations are not requirements by themselves.",
        "Severity rules: critical only for blocked scope/acceptance, testing the wrong product/scenario, money/security/legal/data/mass-regression risk, or when QA cannot write correct tests without the answer. High is for substantial ambiguity, gap, or regression risk that PM/analyst must resolve before acceptance. Medium is useful clarification that does not block test design. Low is a local wording/minor clarification.",
        "Do not raise severity because text says error, 500, blocks, blocker, prod, or critical. Severity must follow product impact.",
        "Keep categories semantically correct. Do not invent facts. Do not duplicate the same issue under several categories.",
      ].join("\n");
    }

    return [
      "REQUIREMENTS_REVIEW_DOMAIN_GATE_CONTRACT:",
      payload,
      `Верни только findings, которые проходят requirements-review domain gate. Обязательного минимума замечаний для этого ${budget.mode === "chunk" ? "чанка" : "scope"} нет.`,
      "Если сильных замечаний только 5 — верни 5. Если сильных замечаний нет — верни пустые массивы findings и только доказанные вопросы.",
      `Используй ${budget.softMaxFindings} как soft upper cap для findings и ${budget.questionsSoftMax} как soft upper cap для вопросов; превышай только ради разных high-impact проблем требований.`,
      "Каждый finding должен отвечать: что не так, почему это важно, кому нужно принять решение или что проверить, что будет плохо при пропуске, каким evidenceId это доказано.",
      "Quality gate находится внутри этого LLM-ответа: backend не будет переписывать слабые findings, выводить impact/action сам или заменять дублирующийся текст. Если пункт не проходит — не включай его.",
      "Используй evidenceRole из NORMALIZED_SOURCE_CONTEXT как классификатор: requirement_source, clarification, design_mockup, discussion, known_defect, qa_logistics, example_data, history_signal, external_noise.",
      "Только requirement_source, clarification и design_mockup могут прямо поддерживать requirements-review finding. discussion/history_signal могут быть контекстом только вместе с requirement evidence. known_defect, qa_logistics, example_data и external_noise не создают findings сами по себе.",
      "Не добивай плотность за счет QA-операционки: стенд, ревизия, merge/revert, временный 500 endpoint, готовность деплоя и комментарии вида «можно тестировать» не являются high/critical review требований, если они не меняют продуктовый scope, acceptance criteria, деньги, безопасность, данные, риск регрессии или тестируемость пользовательского сценария.",
      "Комментарии используй как evidence только там, где они уточняют требование, меняют поведение продукта, добавляют зависимость, подтверждают противоречие, риск денег/данных/безопасности или делают сценарий нетестируемым.",
      "Этот artifact — review требований, а не bug triage. Не дублируй уже найденные дефекты реализации из комментариев, скриншотов, VLM-наблюдений, логов, endpoint-ошибок, ответов бота или текущего UI, если дефект не доказывает отсутствующее/неоднозначное/конфликтующее требование или конкретный acceptance criterion, который QA не сможет проверить.",
      "Скриншоты и картинки считай evidence только если это явно макет, ожидаемое состояние, acceptance-пример или источник требования. Примеры изображений, скриншоты приложения и VLM-наблюдения сами по себе не являются требованиями.",
      "Severity rules: critical — только если блокируется понимание scope/acceptance, есть риск проверить неправильный продукт/сценарий, риск денег/безопасности/юридики/потери данных/массовой регрессии или без ответа нельзя писать корректные тест-кейсы. High — существенная неоднозначность, пробел или регресс-риск, который PM/аналитик должен уточнить до приемки. Medium — важное уточнение без блокировки старта тест-дизайна. Low — локальное улучшение формулировки/minor clarification.",
      "Не повышай severity из-за слов «ошибка», «500», «блокирует», «блокер», «прод», «критично». Severity следует из impact-а.",
      "Категории не смешивай. Факты не выдумывай. Один и тот же дефект не дублируй в нескольких категориях.",
    ].join("\n");
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private mergeArtifacts(
    artifacts: readonly RequirementsReviewArtifact[],
  ): RequirementsReviewArtifact {
    const [first, ...rest] = artifacts;

    if (!first) {
      this.logger.warn(
        "Requirements review chunking produced no successful artifacts",
        {
          module: "core/module-ai/analysis",
          operation: "requirements_review_chunked_generation_empty_artifact",
        },
      );

      throw new AiOutputError(
        "AI_REQUIREMENTS_REVIEW_CHUNKED_GENERATION_FAILED",
        "Requirements review chunking produced no successful artifacts",
      );
    }

    const merged = rest.reduce(
      (merged, artifact) => this.mergeService.merge(merged, artifact),
      first,
    );

    return {
      ...merged,
      taskSummary: this.mergeTaskSummaries(artifacts),
      taskSummaryPage: null,
      executiveSummary: this.mergeExecutiveSummaries(artifacts),
    };
  }

  private mergeTaskSummaries(
    artifacts: readonly RequirementsReviewArtifact[],
  ): RequirementsTaskSummary {
    const first = artifacts[0]?.taskSummary;

    if (!first || artifacts.length <= 1) {
      return (
        first ?? {
          title: "Разбор требований",
          goal: "Собранный scope проверен на риски, пробелы и готовность к QA.",
          scope: ["Scope проанализирован по доступным источникам."],
          actors: [],
          systems: [],
          qaFocus: [
            "Проверить критичные сценарии и открытые вопросы из ревью.",
          ],
          coverage: "Coverage недоступен: review artifact не содержит чанков.",
        }
      );
    }

    return {
      title: first.title,
      goal: first.goal,
      scope: this.mergeSummaryList(
        artifacts.flatMap((item) => item.taskSummary.scope),
      ),
      actors: this.mergeSummaryList(
        artifacts.flatMap((item) => item.taskSummary.actors),
      ),
      systems: this.mergeSummaryList(
        artifacts.flatMap((item) => item.taskSummary.systems),
      ),
      qaFocus: this.mergeSummaryList(
        artifacts.flatMap((item) => item.taskSummary.qaFocus),
      ),
      coverage: this.truncateSummaryText(
        `SOVA разобрала большой scope по ${artifacts.length} чанкам источников. ${first.coverage}`,
        1_200,
      ),
    };
  }

  private mergeExecutiveSummaries(
    artifacts: readonly RequirementsReviewArtifact[],
  ): string {
    if (artifacts.length <= 1) {
      return artifacts[0]?.executiveSummary ?? "";
    }

    const summary = [
      `SOVA выполнила разбор большого scope по ${artifacts.length} чанкам источников и объединила найденные риски, пробелы, зависимости, проверки и вопросы в общий artifact.`,
      ...artifacts.map(
        (artifact, index) => `Чанк ${index + 1}: ${artifact.executiveSummary}`,
      ),
    ].join("\n");

    return summary.length <= 8_000 ? summary : `${summary.slice(0, 7_997)}...`;
  }

  private mergeSummaryList(values: readonly string[]): readonly string[] {
    return this.unique(
      values.map((value) => value.replace(/\s+/g, " ").trim()).filter(Boolean),
    );
  }

  private truncateSummaryText(value: string, max: number): string {
    const text = value.replace(/\s+/g, " ").trim();
    return text.length <= max ? text : `${text.slice(0, max - 3)}...`;
  }

  private resolveGenerationContexts(
    context: SourceContext,
  ): readonly SourceContext[] {
    if (!this.config.requirementsReview.chunkingEnabled) {
      return [context];
    }

    const sourceCount = Math.max(
      context.sourceIndex.usedSourceIds.length,
      context.trackerTasks.length + context.documentationBindings.length,
    );
    const wasTruncated = context.warnings.some(
      (warning) =>
        warning.code === SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
    );

    if (
      !wasTruncated &&
      !this.isContextOversized(context) &&
      sourceCount < this.config.requirementsReview.chunkMinSourceCount
    ) {
      return [context];
    }

    return this.buildChunkedContexts(context);
  }

  private buildChunkedContexts(
    context: SourceContext,
  ): readonly SourceContext[] {
    const maxSources = this.config.requirementsReview.chunkMaxSources;
    const chunks: SourceContext[] = [];
    const consumedDocumentationSourceIds = new Set<string>();

    for (
      let offset = 0;
      offset < context.trackerTasks.length;
      offset += maxSources
    ) {
      const tasks = context.trackerTasks.slice(offset, offset + maxSources);
      const taskSourceIds = new Set(tasks.map((task) => task.sourceId));
      const documentationBindings = context.documentationBindings.filter(
        (binding) => {
          const selected = taskSourceIds.has(binding.trackerSourceId);
          if (selected) {
            consumedDocumentationSourceIds.add(binding.documentation.sourceId);
          }
          return selected;
        },
      );

      chunks.push(
        this.createChunkContext(
          context,
          tasks,
          documentationBindings,
          chunks.length + 1,
        ),
      );
    }

    const orphanDocumentation = context.documentationBindings.filter(
      (binding) =>
        !consumedDocumentationSourceIds.has(binding.documentation.sourceId),
    );

    for (
      let offset = 0;
      offset < orphanDocumentation.length;
      offset += maxSources
    ) {
      chunks.push(
        this.createChunkContext(
          context,
          [],
          orphanDocumentation.slice(offset, offset + maxSources),
          chunks.length + 1,
        ),
      );
    }

    const splitChunks = chunks.flatMap((chunk) => this.splitLosslessly(chunk));

    if (splitChunks.length > 1) {
      return this.decorateChunkText(splitChunks);
    }

    if (this.isContextOversized(context) || this.hasTruncatedWarning(context)) {
      const evidenceChunks = this.splitLosslessly(context);
      return evidenceChunks.length > 1
        ? this.decorateChunkText(evidenceChunks)
        : splitChunks.length === 1
          ? splitChunks
          : [this.markOversizedSourceDegraded(context)];
    }

    return splitChunks.length === 1 && splitChunks[0] !== context
      ? splitChunks
      : [context];
  }

  private splitLosslessly(context: SourceContext): readonly SourceContext[] {
    if (
      !this.isContextOversized(context) &&
      !this.hasTruncatedWarning(context)
    ) {
      return [context];
    }

    const evidenceChunks = this.splitChunkByEvidence(context);
    if (evidenceChunks.length <= 1) {
      return [this.markOversizedSourceDegraded(context)];
    }

    return evidenceChunks.flatMap((chunk) => this.splitLosslessly(chunk));
  }

  private hasTruncatedWarning(context: SourceContext): boolean {
    return context.warnings.some(
      (warning) =>
        warning.code === SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
    );
  }

  private markOversizedSourceDegraded(context: SourceContext): SourceContext {
    if (
      context.warnings.some(
        (warning) =>
          warning.code ===
          SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
      )
    ) {
      return context;
    }

    return {
      ...context,
      warnings: [
        ...context.warnings,
        {
          code: SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
          message: SOURCE_CONTEXT_WARNING_MESSAGE_OVERSIZED_SOURCE_DEGRADED,
          sourceId: context.sourceIndex.usedSourceIds[0],
        },
      ],
    };
  }

  private reformattedWarnings(
    context: SourceContext,
  ): SourceContext["warnings"] {
    return context.warnings.filter(
      (warning) =>
        warning.code !== SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
    );
  }

  private createChunkContext(
    base: SourceContext,
    trackerTasks: SourceContext["trackerTasks"],
    documentationBindings: SourceContext["documentationBindings"],
    chunkIndex: number,
  ): SourceContext {
    const sourceIds = new Set<string>([
      ...trackerTasks.map((task) => task.sourceId),
      ...documentationBindings.map((binding) => binding.documentation.sourceId),
    ]);
    const evidenceSegments = base.evidenceSegments.filter((segment) =>
      this.segmentBelongsToSources(segment.sourceId, sourceIds),
    );
    const formatted = this.formatter.format({
      documentationBindings,
      scopeReferences: base.trackerScopeReferences,
      trackerTasks,
      evidenceSegments,
      maxChars: this.config.requirementsReview.chunkMaxSourceContextChars,
    });
    const baseWarnings = this.reformattedWarnings(base);

    return {
      ...base,
      documentationBindings,
      trackerTasks,
      evidenceSegments,
      sourceIndex: {
        primarySourceIds: this.unique(
          documentationBindings.length > 0
            ? documentationBindings.map(
                (binding) => binding.documentation.sourceId,
              )
            : trackerTasks.map((task) => task.sourceId),
        ),
        usedSourceIds: this.unique([...sourceIds]),
      },
      aiContextText: formatted.text,
      warnings: formatted.wasTruncated
        ? [
            ...baseWarnings,
            {
              code: SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
              message: `Review chunk ${chunkIndex} was truncated by chunk context limit`,
            },
          ]
        : baseWarnings,
      assembledAt: new Date().toISOString(),
    };
  }

  private decorateChunkText(
    chunks: readonly SourceContext[],
  ): readonly SourceContext[] {
    return chunks.map((context, index) => ({
      ...context,
      aiContextText: [
        "[REVIEW_CONTEXT_CHUNK]",
        `chunk=${index + 1}/${chunks.length}`,
        `trackerTasks=${context.trackerTasks.length}`,
        `documentationSources=${context.documentationBindings.length}`,
        `usedSources=${context.sourceIndex.usedSourceIds.length}`,
        "scope=Analyze this chunk deeply. The final SOVA artifact will merge all chunks, so do not skip findings just because this is a shard.",
        "",
        context.aiContextText,
      ].join("\n"),
    }));
  }

  private unique(values: Iterable<string>): readonly string[] {
    return [...new Set(values)];
  }

  private contextFingerprint(context: SourceContext): string {
    return createHash("sha256")
      .update(
        JSON.stringify({
          streamKind: "requirements_review",
          sourceIds: context.sourceIndex.usedSourceIds,
          evidenceIds: context.evidenceSegments.map(
            (segment) => segment.evidenceId,
          ),
          trackerTaskSourceIds: context.trackerTasks.map(
            (task) => task.sourceId,
          ),
          documentationSourceIds: context.documentationBindings.map(
            (binding) => binding.documentation.sourceId,
          ),
          aiContextText: context.aiContextText,
        }),
      )
      .digest("hex");
  }

  private splitChunkByEvidence(
    context: SourceContext,
  ): readonly SourceContext[] {
    if (context.evidenceSegments.length <= 1) {
      return [context];
    }

    const groups = this.groupEvidenceSegments(context);
    if (groups.length <= 1) {
      return [context];
    }

    return groups.map((evidenceSegments, index) =>
      this.createEvidenceChunkContext(context, evidenceSegments, index + 1),
    );
  }

  private groupEvidenceSegments(
    context: SourceContext,
  ): readonly SourceContext["evidenceSegments"][] {
    const groups: SourceContext["evidenceSegments"][] = [];
    let current: SourceContext["evidenceSegments"][number][] = [];
    let currentChars = 0;
    const maxChars = Math.max(
      20_000,
      Math.floor(
        this.config.requirementsReview.chunkMaxSourceContextChars * 0.72,
      ),
    );

    for (const segment of context.evidenceSegments) {
      const segmentChars = segment.quote.length + segment.label.length + 160;
      const shouldStartNext =
        current.length > 0 && currentChars + segmentChars > maxChars;

      if (shouldStartNext) {
        groups.push(current);
        current = [];
        currentChars = 0;
      }

      current.push(segment);
      currentChars += segmentChars;
    }

    if (current.length > 0) {
      groups.push(current);
    }

    return groups;
  }

  private createEvidenceChunkContext(
    base: SourceContext,
    evidenceSegments: SourceContext["evidenceSegments"],
    chunkIndex: number,
  ): SourceContext {
    const evidenceSourceIds = new Set(
      evidenceSegments.map((segment) => segment.sourceId),
    );
    const trackerTasks = base.trackerTasks.filter((task) =>
      this.sourceSetContainsOrExtends(evidenceSourceIds, task.sourceId),
    );
    const documentationBindings = base.documentationBindings.filter(
      (binding) =>
        evidenceSourceIds.has(binding.documentation.sourceId) ||
        evidenceSourceIds.has(binding.trackerSourceId) ||
        this.sourceSetContainsOrExtends(
          evidenceSourceIds,
          binding.trackerSourceId,
        ),
    );
    const fallbackTasks =
      trackerTasks.length > 0 ? trackerTasks : base.trackerTasks.slice(0, 1);
    const sourceIds = new Set<string>([
      ...fallbackTasks.map((task) => task.sourceId),
      ...documentationBindings.map((binding) => binding.documentation.sourceId),
      ...evidenceSourceIds,
    ]);
    const formatted = this.formatter.format({
      documentationBindings,
      scopeReferences: base.trackerScopeReferences,
      trackerTasks: fallbackTasks,
      evidenceSegments,
      maxChars: this.config.requirementsReview.chunkMaxSourceContextChars,
    });
    const baseWarnings = this.reformattedWarnings(base);

    return {
      ...base,
      documentationBindings,
      trackerTasks: fallbackTasks,
      evidenceSegments,
      sourceIndex: {
        primarySourceIds: this.unique([...evidenceSourceIds]),
        usedSourceIds: this.unique([...sourceIds]),
      },
      aiContextText: formatted.text,
      warnings: formatted.wasTruncated
        ? [
            ...baseWarnings,
            {
              code: SOURCE_CONTEXT_WARNING_CODE_AI_CONTEXT_TRUNCATED,
              message: `Review evidence chunk ${chunkIndex} was truncated by chunk context limit`,
            },
          ]
        : baseWarnings,
      assembledAt: new Date().toISOString(),
    };
  }

  private isContextOversized(context: SourceContext): boolean {
    return (
      context.aiContextText.length >
      this.config.requirementsReview.chunkMaxSourceContextChars
    );
  }

  private segmentBelongsToSources(
    segmentSourceId: string,
    sourceIds: ReadonlySet<string>,
  ): boolean {
    if (sourceIds.has(segmentSourceId)) return true;

    for (const sourceId of sourceIds) {
      if (segmentSourceId.startsWith(`${sourceId}:`)) {
        return true;
      }
    }

    return false;
  }

  private sourceSetContainsOrExtends(
    sourceIds: ReadonlySet<string>,
    parentSourceId: string,
  ): boolean {
    if (sourceIds.has(parentSourceId)) return true;

    for (const sourceId of sourceIds) {
      if (sourceId.startsWith(`${parentSourceId}:`)) {
        return true;
      }
    }

    return false;
  }

  private withReviewAnalyticsFocus(
    result: RequirementsReviewGenerationResult,
  ): RequirementsReviewGenerationResult {
    const artifact = this.reviewAnalyticsFocus.decorateReview(result.artifact, {
      scopeId: "requirements_review_generation",
      trackerKey: result.artifact.taskSummary.title,
    });

    return artifact && artifact !== result.artifact
      ? {
          ...result,
          artifact,
        }
      : result;
  }

  private async applyLlmReviewAnalyticsFocus(
    result: RequirementsReviewGenerationResult,
    language: "ru" | "en",
    modelSelection: AiModelSelection,
    qaFocusProgress?: RequirementsReviewQaFocusProgressHook,
  ): Promise<RequirementsReviewGenerationResult> {
    const acceptedItemsCount =
      this.countReviewFindings(result.artifact) + result.artifact.questions.length;

    if (result.artifact.reviewAnalyticsFocus) {
      await qaFocusProgress?.({
        status: "skipped",
        acceptedItemsCount,
        focusItemsCount: this.countReviewAnalyticsFocusItems(
          result.artifact.reviewAnalyticsFocus,
        ),
        selectionMode: "existing",
        reason: "review_already_contains_focus",
      });
      return result;
    }

    if (!this.qaFocusGenerator) {
      await qaFocusProgress?.({
        status: "skipped",
        acceptedItemsCount,
        focusItemsCount: 0,
        reason: "qa_focus_generator_unavailable",
      });
      return result;
    }

    await qaFocusProgress?.({
      status: "started",
      acceptedItemsCount,
    });

    const generated = await this.qaFocusGenerator.generate(
      result.artifact,
      language,
      modelSelection,
    );

    if (!generated.focus) {
      await qaFocusProgress?.({
        status: "completed",
        acceptedItemsCount,
        focusItemsCount: 0,
        selectionMode: generated.outboundAudit ? "llm" : "unavailable",
        reason: generated.outboundAudit
          ? "llm_returned_no_valid_focus"
          : "llm_unavailable_or_disabled",
      });
      return {
        ...result,
        aiOutboundAuditTrail: [
          ...result.aiOutboundAuditTrail,
          ...(generated.outboundAudit ? [generated.outboundAudit] : []),
        ],
      };
    }

    await qaFocusProgress?.({
      status: "completed",
      acceptedItemsCount,
      focusItemsCount: this.countReviewAnalyticsFocusItems(generated.focus),
      selectionMode: "llm",
    });

    return {
      artifact: {
        ...result.artifact,
        reviewAnalyticsFocus: generated.focus,
      },
      aiOutboundAuditTrail: [
        ...result.aiOutboundAuditTrail,
        ...(generated.outboundAudit ? [generated.outboundAudit] : []),
      ],
    };
  }

  private countReviewAnalyticsFocusItems(
    focus: NonNullable<RequirementsReviewArtifact["reviewAnalyticsFocus"]>,
  ): number {
    return focus.groups.reduce(
      (total, group) => total + group.items.length,
      0,
    );
  }


  private async applyFinalAcceptance(
    primaryResult: RequirementsReviewGenerationResult,
    context: SourceContext,
    modelSelection: AiModelSelection,
  ): Promise<RequirementsReviewGenerationResult> {
    if (!this.config.ai.orchestration.finalReviewEnabled) {
      return primaryResult;
    }

    const request = {
      schemaName: "requirements_review",
      schema: requirementsReviewJsonSchema,
      prompt: this.buildFinalAcceptancePrompt(primaryResult.artifact, context),
      modelSelection,
      metadata: {
        streamKind: "final_artifact_review",
        artifactStreamId: "requirements_review",
        workflowNodeId: "review-final-acceptance",
      },
    } as const;

    try {
      const raw = await this.externalAcceptance.accept(request);

      if (!raw) {
        return primaryResult;
      }

      const acceptance = this.parseAndValidate(raw.output, context);
      const acceptedArtifact = this.applyAcceptanceReview(
        primaryResult.artifact,
        acceptance,
      );
      return {
        artifact: this.withCoverageMetadata(
          acceptedArtifact,
          context,
          primaryResult.artifact.chunkManifest ?? [],
        ),
        aiOutboundAuditTrail: [
          ...primaryResult.aiOutboundAuditTrail,
          ...(raw.outboundAudit ? [raw.outboundAudit] : []),
        ],
      };
    } catch (error) {
      if (this.config.ai.externalAcceptanceRequired) {
        throw error;
      }

      this.logger.warn("Final requirements review acceptance ignored", {
        schemaName: request.schemaName,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });

      return primaryResult;
    }
  }

  private withCoverageMetadata(
    artifact: RequirementsReviewArtifact,
    context: SourceContext,
    manifest: readonly AiChunkManifestEntry[] = [],
  ): RequirementsReviewArtifact {
    const sourceLedger = this.buildSourceLedger(context, manifest);
    return {
      ...artifact,
      sourceLedger,
      coverageMap: this.buildCoverageMap(artifact, context, manifest),
      chunkManifest: manifest,
    };
  }

  private buildSourceLedger(
    context: SourceContext,
    manifest: readonly AiChunkManifestEntry[],
  ): AiArtifactSourceLedger {
    return {
      sourceCount: context.sourceIndex.usedSourceIds.length,
      sourceIds: context.sourceIndex.usedSourceIds,
      trackerTaskKeys: context.trackerTasks.map((task) => task.key),
      chunkIds: manifest.map((entry) => entry.chunkId),
      warnings: context.warnings.map((warning) => ({
        code: warning.code,
        sourceId: warning.sourceId ?? null,
      })),
      generatedAt: new Date().toISOString(),
    };
  }

  private buildCoverageMap(
    artifact: RequirementsReviewArtifact,
    context: SourceContext,
    manifest: readonly AiChunkManifestEntry[],
  ): readonly AiCoverageMapEntry[] {
    const artifactSourceIds = new Set(this.collectArtifactSourceIds(artifact));
    const chunksBySource = new Map<string, AiChunkManifestEntry[]>();
    for (const entry of manifest) {
      for (const sourceId of entry.sourceIds) {
        const current = chunksBySource.get(sourceId) ?? [];
        current.push(entry);
        chunksBySource.set(sourceId, current);
      }
    }

    return context.sourceIndex.usedSourceIds.map((sourceId) => {
      const chunks = chunksBySource.get(sourceId) ?? [];
      const warnings = [
        ...context.warnings
          .filter(
            (warning) => warning.sourceId === sourceId || !warning.sourceId,
          )
          .map((warning) => warning.code),
        ...chunks.flatMap((chunk) => chunk.warnings),
      ];
      const failed = chunks.some((chunk) => chunk.status === "failed");
      const degraded =
        chunks.some((chunk) => chunk.status === "degraded") ||
        warnings.includes(
          SOURCE_CONTEXT_WARNING_CODE_OVERSIZED_SOURCE_DEGRADED,
        );
      const coveredByArtifact = artifactSourceIds.has(sourceId);
      const status: AiCoverageMapEntry["status"] = failed
        ? coveredByArtifact
          ? "weakly_covered"
          : "not_covered"
        : degraded
          ? "degraded"
          : coveredByArtifact
            ? "covered"
            : chunks.some((chunk) => chunk.status === "succeeded")
              ? "weakly_covered"
              : "not_covered";

      return {
        sourceId,
        status,
        artifactRefs: this.unique(
          chunks.flatMap((chunk) => chunk.artifactRefs),
        ),
        warnings: this.unique(warnings),
      };
    });
  }

  private buildFinalAcceptancePrompt(
    artifact: RequirementsReviewArtifact,
    context: SourceContext,
  ): string {
    const compactArtifact = JSON.stringify(artifact);
    const sourceLedger = {
      sourceCount: context.sourceIndex.usedSourceIds.length,
      trackerTaskKeys: context.trackerTasks.map((task) => task.key),
      documentationSourceIds: context.documentationBindings.map(
        (binding) => binding.documentation.sourceId,
      ),
      coveredSourceIds: this.collectArtifactSourceIds(artifact),
      warnings: context.warnings.map((warning) => ({
        code: warning.code,
        sourceId: warning.sourceId ?? null,
      })),
    };

    return [
      "Ты — финальный reviewer Sova. Проверяй compact merged artifact, а не raw source context.",
      "Не требуй полный исходный контекст. Работай с merged artifact, source ledger, coverage map и warning list.",
      "Верни полноценный requirements_review JSON artifact по контракту. Твоя главная роль — собрать итог из уже готовых chunk-items: убрать слабое, объединить точные дубли, сохранить сильное, но не добавлять новые findings/questions.",
      "Для каждого finding сохрани разные поля: title — короткое название проблемы; description — что именно не так; impact — чем это опасно и для кого; action — что нужно сделать дальше. Эти поля не должны дублировать друг друга.",
      "Верни reviewAnalyticsFocus: null. Risk-based QA focus строится отдельным post-processing слоем из уже принятых findings/questions после stable id decoration.",
      "Не восстанавливай слабые пункты ради coverage. Если finding не помогает предотвратить ошибку в требованиях, тест-дизайне, бизнес-логике, регрессии или релизном риске — удали его.",
      "Запрещено добавлять новые findings/questions: каждый возвращённый finding/question должен соответствовать одному из items в MERGED_REQUIREMENTS_REVIEW_ARTIFACT и использовать только его evidenceRefs.",
      "Нельзя добавлять выводы только по sourceIds из SOURCE_LEDGER: каждый finding/question должен иметь настоящий evidenceId из evidenceRefs исходного artifact.",
      "Не повышай и не добавляй QA-операционку как high/critical review требований: стенд, ревизия, merge/revert, временный 500 endpoint и статус «можно тестировать» важны только если меняют продуктовый scope, acceptance criteria, деньги, безопасность, данные, регрессию или тестируемость пользовательского сценария.",
      "Не превращай artifact в bug triage: уже известные дефекты из комментариев, скриншотов, VLM-наблюдений, логов, ответов бота и текущего UI не добавляй, если они не показывают пробел/конфликт/неоднозначность требований.",
      "Понижай severity: critical допустим только для блокировки scope/acceptance, риска проверить неправильный продукт/сценарий, денег, безопасности, юридики, потери данных, массовой регрессии или невозможности написать корректные тест-кейсы.",
      "RAW_CONTEXT_NOT_PROVIDED=true",
      "SOURCE_LEDGER:",
      JSON.stringify(sourceLedger),
      "MERGED_REQUIREMENTS_REVIEW_ARTIFACT:",
      compactArtifact,
    ].join("\n");
  }

  private collectArtifactSourceIds(
    artifact: RequirementsReviewArtifact,
  ): readonly string[] {
    const payload = JSON.stringify(artifact);
    const matches = payload.match(/\"sourceIds\":\s*\[[^\]]*\]/g) ?? [];
    const ids = new Set<string>();
    for (const match of matches) {
      try {
        const arrayStart = match.indexOf("[");
        if (arrayStart < 0) continue;
        const parsed = JSON.parse(match.slice(arrayStart)) as unknown;
        if (Array.isArray(parsed)) {
          parsed.forEach((value) => {
            if (typeof value === "string") ids.add(value);
          });
        }
      } catch {
        // Best-effort compact coverage only; semantic validator remains authoritative.
      }
    }
    return [...ids];
  }

  private applyAcceptanceReview(
    primary: RequirementsReviewArtifact,
    acceptance: RequirementsReviewArtifact,
  ): RequirementsReviewArtifact {
    const acceptedItemsCount =
      this.countReviewFindings(acceptance) + acceptance.questions.length;

    if (acceptedItemsCount === 0) {
      return primary;
    }

    const primaryItemsCount =
      this.countReviewFindings(primary) + primary.questions.length;
    let keptItemsCount = 0;
    const nextSections = REQUIREMENTS_REVIEW_FINDING_SECTIONS.reduce(
      (accumulator, section) => {
        const accepted = [...acceptance[section]];
        const findings: RequirementsFinding[] = [];

        for (const primaryFinding of primary[section]) {
          const matched = this.takeMatchingFinding(primaryFinding, accepted);
          if (matched) {
            findings.push(matched);
            keptItemsCount += 1;
          }
        }

        return {
          ...accumulator,
          [section]: findings,
        };
      },
      {} as Record<
        (typeof REQUIREMENTS_REVIEW_FINDING_SECTIONS)[number],
        readonly RequirementsFinding[]
      >,
    );
    const acceptedQuestions = [...acceptance.questions];
    const questions: RequirementsQuestion[] = [];

    for (const primaryQuestion of primary.questions) {
      const matched = this.takeMatchingQuestion(
        primaryQuestion,
        acceptedQuestions,
      );
      if (matched) {
        questions.push(matched);
        keptItemsCount += 1;
      }
    }

    if (primaryItemsCount > 0 && keptItemsCount === 0) {
      return primary;
    }

    return {
      ...primary,
      ...nextSections,
      questions,
      reviewAnalyticsFocus: acceptance.reviewAnalyticsFocus ?? null,
    };
  }

  private takeMatchingFinding(
    item: RequirementsFinding,
    candidates: RequirementsFinding[],
  ): RequirementsFinding | null {
    const index = candidates.findIndex((candidate) =>
      this.sameFinding(item, candidate),
    );
    if (index < 0) return null;

    const [matched] = candidates.splice(index, 1);
    return matched ?? null;
  }

  private takeMatchingQuestion(
    item: RequirementsQuestion,
    candidates: RequirementsQuestion[],
  ): RequirementsQuestion | null {
    const index = candidates.findIndex((candidate) =>
      this.sameQuestion(item, candidate),
    );
    if (index < 0) return null;

    const [matched] = candidates.splice(index, 1);
    return matched ?? null;
  }

  private sameFinding(
    left: RequirementsFinding,
    right: RequirementsFinding,
  ): boolean {
    return (
      this.normalizedReviewKey(left.title, left.description) ===
        this.normalizedReviewKey(right.title, right.description) ||
      this.evidenceSignature(left.evidenceRefs) ===
        this.evidenceSignature(right.evidenceRefs)
    );
  }

  private sameQuestion(
    left: RequirementsQuestion,
    right: RequirementsQuestion,
  ): boolean {
    return (
      this.normalizedReviewKey(left.question, left.rationale) ===
        this.normalizedReviewKey(right.question, right.rationale) ||
      this.evidenceSignature(left.evidenceRefs) ===
        this.evidenceSignature(right.evidenceRefs)
    );
  }

  private normalizedReviewKey(left: string, right: string): string {
    return `${left}\n${right}`.toLowerCase().replace(/\s+/g, " ").trim();
  }

  private evidenceSignature(refs: readonly { evidenceId: string }[]): string {
    return refs
      .map((ref) => ref.evidenceId)
      .sort()
      .join("|");
  }

  private countReviewFindings(artifact: RequirementsReviewArtifact): number {
    return REQUIREMENTS_REVIEW_FINDING_SECTIONS.reduce(
      (total, section) => total + artifact[section].length,
      0,
    );
  }

  private appendCoverageLedger(
    executiveSummary: string,
    manifest: readonly import("../../types/ai-orchestration/ai-orchestration.types").AiChunkManifestEntry[],
  ): string {
    const failed = manifest.filter((entry) => entry.status === "failed");
    const degraded = manifest.filter((entry) => entry.status === "degraded");
    const ledgerLine = `Chunk ledger: ${manifest.length} chunks, ${failed.length} failed, ${degraded.length} degraded.`;
    return [executiveSummary, ledgerLine].filter(Boolean).join("\n");
  }

  private parseAndValidate(
    output: unknown,
    context: SourceContext,
  ): RequirementsReviewArtifact {
    const normalizedOutput = this.normalizeRequirementsReviewOutput(
      output,
      context,
    );
    const parsed = requirementsReviewSchema.safeParse(normalizedOutput);

    if (!parsed.success) {
      this.logger.warn(
        "AI requirements review normalized output did not match the contract",
        {
          module: "core/module-ai/analysis",
          operation: "requirements_review_schema_validation",
          issues: parsed.error.issues.slice(0, 12).map((issue) => ({
            path: issue.path.join("."),
            code: issue.code,
            message: issue.message,
          })),
        },
      );
      throw new AiOutputError(
        "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
        "AI requirements review output did not match the contract",
      );
    }

    return this.semanticValidator.validate(parsed.data, context);
  }

  private parseAndValidateChunk(
    output: unknown,
    context: SourceContext,
    chunkId: string,
    language: "ru" | "en",
  ): RequirementsReviewArtifact {
    const normalizedOutput = this.normalizeRequirementsReviewChunkOutput(
      output,
      context,
      chunkId,
    );
    const parsed = requirementsReviewChunkSchema.safeParse(normalizedOutput);

    if (!parsed.success) {
      this.logger.warn(
        "AI requirements review chunk output did not match the contract",
        {
          module: "core/module-ai/analysis",
          operation: "requirements_review_chunk_schema_validation",
          chunkId,
          issues: parsed.error.issues.slice(0, 12).map((issue) => ({
            path: issue.path.join("."),
            code: issue.code,
            message: issue.message,
          })),
        },
      );
      throw new AiOutputError(
        "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
        "AI requirements review chunk output did not match the contract",
      );
    }

    const draft = this.chunkDraftToReviewDraftArtifact(
      parsed.data,
      context,
      chunkId,
      language,
    );

    return this.validateChunkDraftArtifact(draft, context, chunkId);
  }

  private chunkDraftToReviewDraftArtifact(
    chunk: RequirementsReviewChunkDraftArtifact,
    context: SourceContext,
    chunkId: string,
    language: "ru" | "en",
  ): RequirementsReviewDraftArtifact {
    return {
      taskSummary: this.buildChunkTaskSummary(context, chunkId, language),
      executiveSummary: this.buildChunkExecutiveSummary(
        chunk,
        context,
        chunkId,
        language,
      ),
      risks: this.chunkFindingsToDraftFindings("risks", chunk.risks, language),
      ambiguities: this.chunkFindingsToDraftFindings(
        "ambiguities",
        chunk.ambiguities,
        language,
      ),
      contradictions: this.chunkFindingsToDraftFindings(
        "contradictions",
        chunk.contradictions,
        language,
      ),
      gaps: this.chunkFindingsToDraftFindings("gaps", chunk.gaps, language),
      dependencies: this.chunkFindingsToDraftFindings(
        "dependencies",
        chunk.dependencies,
        language,
      ),
      nonTestableAreas: this.chunkFindingsToDraftFindings(
        "nonTestableAreas",
        chunk.nonTestableAreas,
        language,
      ),
      criticalChecks: this.chunkFindingsToDraftFindings(
        "criticalChecks",
        chunk.criticalChecks,
        language,
      ),
      questions: chunk.questions,
      reviewAnalyticsFocus: null,
    };
  }

  private chunkFindingsToDraftFindings(
    section: RequirementsReviewFindingSection,
    findings: readonly RequirementsReviewChunkFindingDraft[],
    language: "ru" | "en",
  ): readonly RequirementsFindingDraft[] {
    return findings.map((finding) => ({
      title: this.buildChunkFindingTitle(section, finding, language),
      description: this.truncateText(finding.issue, 4_000),
      impact: finding.impact,
      action: finding.action,
      severity: finding.severity,
      evidence: finding.evidence,
    }));
  }

  private buildChunkFindingTitle(
    section: RequirementsReviewFindingSection,
    finding: RequirementsReviewChunkFindingDraft,
    language: "ru" | "en",
  ): string {
    const issue = this.truncateText(finding.issue, 240);
    const explicitTitle = finding.title?.trim();
    if (
      explicitTitle &&
      !this.isEquivalentHumanCopy(explicitTitle, [finding.issue])
    ) {
      return this.truncateText(explicitTitle, 300);
    }

    const conciseIssue =
      this.deriveFindingTitleFromText(finding.issue) ?? issue;
    const label = this.chunkFindingSectionTitleLabel(section, language);
    return this.truncateText(`${label}: ${conciseIssue}`, 300);
  }

  private chunkFindingSectionTitleLabel(
    section: RequirementsReviewFindingSection,
    language: "ru" | "en",
  ): string {
    const labels: Record<
      RequirementsReviewFindingSection,
      { ru: string; en: string }
    > = {
      risks: { ru: "Риск", en: "Risk" },
      ambiguities: { ru: "Неоднозначность", en: "Ambiguity" },
      contradictions: { ru: "Противоречие", en: "Contradiction" },
      gaps: { ru: "Пробел", en: "Gap" },
      dependencies: { ru: "Зависимость", en: "Dependency" },
      nonTestableAreas: { ru: "Нетестируемость", en: "Non-testable area" },
      criticalChecks: { ru: "Критичная проверка", en: "Critical check" },
    };

    return labels[section][language];
  }

  private validateChunkDraftArtifact(
    draft: RequirementsReviewDraftArtifact,
    context: SourceContext,
    chunkId: string,
  ): RequirementsReviewArtifact {
    const filteredDraft = this.filterInvalidChunkDraftItems(
      draft,
      context,
      chunkId,
    );

    return this.semanticValidator.validate(filteredDraft, context);
  }

  private filterInvalidChunkDraftItems(
    draft: RequirementsReviewDraftArtifact,
    context: SourceContext,
    chunkId: string,
  ): RequirementsReviewDraftArtifact {
    const filteredSections = this.emptyDraftFindingSections();
    let droppedFindings = 0;

    for (const section of REQUIREMENTS_REVIEW_SCHEMA_SECTION_KEYS) {
      draft[section].forEach((finding, index) => {
        if (
          this.isSemanticallyValidChunkFinding(draft, section, finding, context)
        ) {
          filteredSections[section].push(finding);
          return;
        }
        droppedFindings += 1;
        this.logger.warn(
          "AI requirements review chunk finding failed semantic item contract",
          {
            module: "core/module-ai/analysis",
            operation: "requirements_review_chunk_item_filter",
            chunkId,
            section,
            itemIndex: index,
          },
        );
      });
    }

    const questions: RequirementsQuestionDraft[] = [];
    let droppedQuestions = 0;
    draft.questions.forEach((question, index) => {
      if (this.isSemanticallyValidChunkQuestion(draft, question, context)) {
        questions.push(question);
        return;
      }
      droppedQuestions += 1;
      this.logger.warn(
        "AI requirements review chunk question failed semantic item contract",
        {
          module: "core/module-ai/analysis",
          operation: "requirements_review_chunk_item_filter",
          chunkId,
          itemIndex: index,
        },
      );
    });

    if (droppedFindings === 0 && droppedQuestions === 0) {
      return draft;
    }

    return {
      ...draft,
      risks: filteredSections.risks,
      ambiguities: filteredSections.ambiguities,
      contradictions: filteredSections.contradictions,
      gaps: filteredSections.gaps,
      dependencies: filteredSections.dependencies,
      nonTestableAreas: filteredSections.nonTestableAreas,
      criticalChecks: filteredSections.criticalChecks,
      questions,
    };
  }

  private isSemanticallyValidChunkFinding(
    draft: RequirementsReviewDraftArtifact,
    section: RequirementsReviewFindingSection,
    finding: RequirementsFindingDraft,
    context: SourceContext,
  ): boolean {
    const sections = this.emptyDraftFindingSections();
    sections[section].push(finding);

    return this.isSemanticallyValidChunkProbe(
      {
        ...draft,
        risks: sections.risks,
        ambiguities: sections.ambiguities,
        contradictions: sections.contradictions,
        gaps: sections.gaps,
        dependencies: sections.dependencies,
        nonTestableAreas: sections.nonTestableAreas,
        criticalChecks: sections.criticalChecks,
        questions: [],
      },
      context,
    );
  }

  private isSemanticallyValidChunkQuestion(
    draft: RequirementsReviewDraftArtifact,
    question: RequirementsQuestionDraft,
    context: SourceContext,
  ): boolean {
    const sections = this.emptyDraftFindingSections();

    return this.isSemanticallyValidChunkProbe(
      {
        ...draft,
        risks: sections.risks,
        ambiguities: sections.ambiguities,
        contradictions: sections.contradictions,
        gaps: sections.gaps,
        dependencies: sections.dependencies,
        nonTestableAreas: sections.nonTestableAreas,
        criticalChecks: sections.criticalChecks,
        questions: [question],
      },
      context,
    );
  }

  private isSemanticallyValidChunkProbe(
    draft: RequirementsReviewDraftArtifact,
    context: SourceContext,
  ): boolean {
    try {
      this.semanticValidator.validate(draft, context);
      return true;
    } catch (error) {
      if (this.isChunkItemContractError(error)) {
        return false;
      }
      throw error;
    }
  }

  private isChunkItemContractError(error: unknown): boolean {
    return (
      error instanceof AiOutputError &&
      (error.code === "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID" ||
        error.code === "AI_OUTPUT_UNKNOWN_EVIDENCE")
    );
  }

  private recordRequirementsReviewContextProblem(
    input: Readonly<{
      schemaName: string;
      streamKind: string;
      role: string;
      model: string | null;
      chunkId: string | null;
    }>,
    error: unknown,
  ): void {
    if (!this.problems || !this.isRequirementsReviewSchemaInvalid(error)) {
      return;
    }

    this.problems.recordRequirementsReviewContextProblem({
      ...input,
      code: "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
      message: this.requirementsReviewErrorMessage(error),
    });
  }

  private isRequirementsReviewSchemaInvalid(error: unknown): boolean {
    return error instanceof AiOutputError &&
      error.code === "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID";
  }

  private requirementsReviewErrorMessage(error: unknown): string {
    return error instanceof Error && error.message.trim().length > 0
      ? error.message
      : "AI requirements review output did not match the contract";
  }

  private emptyDraftFindingSections(): Record<
    RequirementsReviewFindingSection,
    RequirementsFindingDraft[]
  > {
    return {
      risks: [],
      ambiguities: [],
      contradictions: [],
      gaps: [],
      dependencies: [],
      nonTestableAreas: [],
      criticalChecks: [],
    };
  }

  private buildChunkTaskSummary(
    context: SourceContext,
    chunkId: string,
    language: "ru" | "en",
  ): RequirementsTaskSummary {
    const chunkLabel = this.humanChunkLabel(chunkId);
    const trackerKeys = this.unique(
      context.trackerTasks.map((task) => task.key),
    );
    const documentationIds = this.unique(
      context.documentationBindings.map(
        (binding) => binding.documentation.sourceId,
      ),
    );
    const scope = this.buildChunkScopeSummary(
      context,
      trackerKeys,
      documentationIds,
      language,
    );
    const coverage =
      language === "en"
        ? `Chunk coverage: ${context.sourceIndex.usedSourceIds.length} sources, ${context.evidenceSegments.length} evidence segments${this.hasTruncatedWarning(context) ? ", truncated" : ""}.`
        : `Покрытие чанка: ${context.sourceIndex.usedSourceIds.length} источников, ${context.evidenceSegments.length} evidence-сегментов${this.hasTruncatedWarning(context) ? ", контекст урезан" : ""}.`;

    return {
      title:
        language === "en"
          ? `Requirements review chunk ${chunkLabel}`
          : `Разбор чанка требований ${chunkLabel}`,
      goal:
        language === "en"
          ? "Analyze the chunk evidence and produce only grounded requirements-review items."
          : "Разобрать evidence чанка и вернуть только доказанные review items по требованиям.",
      scope,
      actors: [],
      systems: [],
      qaFocus:
        language === "en"
          ? [
              "Use the returned findings and questions as the chunk-level QA signal.",
            ]
          : [
              "Использовать findings и questions чанка как QA-сигнал уровня чанка.",
            ],
      coverage: this.truncateSummaryText(coverage, 1_200),
    };
  }

  private buildChunkScopeSummary(
    context: SourceContext,
    trackerKeys: readonly string[],
    documentationIds: readonly string[],
    language: "ru" | "en",
  ): readonly string[] {
    const items: string[] = [];
    if (trackerKeys.length > 0) {
      items.push(
        language === "en"
          ? `Tracker tasks: ${this.compactList(trackerKeys, 12)}`
          : `Tracker-задачи: ${this.compactList(trackerKeys, 12)}`,
      );
    }
    if (documentationIds.length > 0) {
      items.push(
        language === "en"
          ? `Documentation sources: ${this.compactList(documentationIds, 8)}`
          : `Документация: ${this.compactList(documentationIds, 8)}`,
      );
    }
    if (items.length === 0) {
      items.push(
        language === "en"
          ? `Source ids: ${this.compactList(context.sourceIndex.usedSourceIds, 12)}`
          : `Source ids: ${this.compactList(context.sourceIndex.usedSourceIds, 12)}`,
      );
    }

    return items.map((item) => this.truncateSummaryText(item, 320));
  }

  private buildChunkExecutiveSummary(
    chunk: RequirementsReviewChunkDraftArtifact,
    context: SourceContext,
    chunkId: string,
    language: "ru" | "en",
  ): string {
    const chunkLabel = this.humanChunkLabel(chunkId);
    const findingsCount = this.countChunkFindings(chunk);
    const questionsCount = chunk.questions.length;
    const text =
      language === "en"
        ? `Chunk ${chunkLabel} analyzed ${context.sourceIndex.usedSourceIds.length} sources and ${context.evidenceSegments.length} evidence segments. The chunk returned ${findingsCount} publishable findings and ${questionsCount} grounded questions.`
        : `Чанк ${chunkLabel} разобрал ${context.sourceIndex.usedSourceIds.length} источников и ${context.evidenceSegments.length} evidence-сегментов. Чанк вернул ${findingsCount} готовых findings и ${questionsCount} доказанных questions.`;

    return this.truncateSummaryText(text, 8_000);
  }

  private countChunkFindings(
    chunk: Readonly<
      Record<RequirementsReviewFindingSection, readonly unknown[]>
    >,
  ): number {
    return REQUIREMENTS_REVIEW_SCHEMA_SECTION_KEYS.reduce(
      (total, section) => total + chunk[section].length,
      0,
    );
  }

  private compactList(values: readonly string[], maxItems: number): string {
    const compact = values.slice(0, maxItems).join(", ");
    const hiddenCount = Math.max(0, values.length - maxItems);
    return hiddenCount > 0 ? `${compact} +${hiddenCount}` : compact || "n/a";
  }

  private humanChunkLabel(chunkId: string): string {
    const match = chunkId.match(/chunk-(\d+)$/);
    return match?.[1] ?? chunkId;
  }

  private normalizeRequirementsReviewChunkOutput(
    output: unknown,
    context: SourceContext,
    chunkId: string,
  ): unknown {
    const root = this.resolveReviewOutputRoot(output);
    if (!this.looksLikeReviewRoot(root)) {
      return output;
    }

    const findingsBySection = this.emptyUnknownFindingSections();
    const droppedFindingReasons = this.emptyChunkFindingRejectReasons();
    let rawFindingsCount = 0;

    for (const section of REQUIREMENTS_REVIEW_SCHEMA_SECTION_KEYS) {
      const sectionItems = this.firstFindingSectionArray(root, section);
      rawFindingsCount += sectionItems?.length ?? 0;
      findingsBySection[section].push(
        ...this.normalizeChunkSectionFindingArray(
          sectionItems,
          context,
          droppedFindingReasons,
        ),
      );
    }

    const genericFindings = this.firstArray(root, [
      "findings",
      "items",
      "reviewItems",
      "review_items",
      "issues",
    ]);
    rawFindingsCount += genericFindings?.length ?? 0;

    for (const item of genericFindings ?? []) {
      const normalized = this.normalizeGenericChunkFinding(
        item,
        context,
        droppedFindingReasons,
      );
      if (!normalized) continue;
      findingsBySection[normalized.section].push(normalized.finding);
    }

    const rawQuestions = this.firstArray(root, [
      "questions",
      "openQuestions",
      "open_questions",
      "clarifications",
      "clarificationQuestions",
    ]);
    const questions = this.normalizeChunkQuestionArray(
      rawQuestions,
      context,
    ).slice(0, 60);

    const normalizedOutput = {
      risks: findingsBySection.risks.slice(0, 20),
      ambiguities: findingsBySection.ambiguities.slice(0, 20),
      contradictions: findingsBySection.contradictions.slice(0, 20),
      gaps: findingsBySection.gaps.slice(0, 20),
      dependencies: findingsBySection.dependencies.slice(0, 20),
      nonTestableAreas: findingsBySection.nonTestableAreas.slice(0, 20),
      criticalChecks: findingsBySection.criticalChecks.slice(0, 20),
      questions,
    };

    const keptFindings = this.countChunkFindings(normalizedOutput);
    const droppedFindings = Math.max(0, rawFindingsCount - keptFindings);
    const droppedQuestions = Math.max(
      0,
      (rawQuestions?.length ?? 0) - questions.length,
    );

    if (droppedFindings > 0 || droppedQuestions > 0) {
      this.logger.warn(
        "AI requirements review chunk dropped non-publishable items",
        {
          module: "core/module-ai/analysis",
          operation: "requirements_review_chunk_item_filter",
          chunkId,
          droppedFindings,
          droppedFindingsByReason: this.nonZeroChunkFindingRejectReasons(
            droppedFindingReasons,
          ),
          droppedQuestions,
          keptFindings,
          keptQuestions: questions.length,
        },
      );
    }

    return normalizedOutput;
  }

  private emptyChunkFindingRejectReasons(): Record<
    ChunkFindingRejectReason,
    number
  > {
    return {
      not_object_or_text: 0,
      missing_title: 0,
      missing_description: 0,
      missing_issue: 0,
      missing_impact: 0,
      missing_action: 0,
      missing_severity: 0,
      missing_evidence: 0,
    };
  }

  private incrementChunkFindingRejectReason(
    reasons: Record<ChunkFindingRejectReason, number> | undefined,
    reason: ChunkFindingRejectReason | null,
  ): void {
    if (!reasons || !reason) return;
    reasons[reason] += 1;
  }

  private nonZeroChunkFindingRejectReasons(
    reasons: Record<ChunkFindingRejectReason, number>,
  ): Partial<Record<ChunkFindingRejectReason, number>> {
    return Object.fromEntries(
      Object.entries(reasons).filter(([, count]) => count > 0),
    ) as Partial<Record<ChunkFindingRejectReason, number>>;
  }

  private emptyUnknownFindingSections(): Record<
    RequirementsReviewFindingSection,
    UnknownRecord[]
  > {
    return {
      risks: [],
      ambiguities: [],
      contradictions: [],
      gaps: [],
      dependencies: [],
      nonTestableAreas: [],
      criticalChecks: [],
    };
  }

  private normalizeChunkSectionFindingArray(
    value: readonly unknown[] | null,
    context: SourceContext,
    droppedReasons?: Record<ChunkFindingRejectReason, number>,
  ): readonly UnknownRecord[] {
    if (!value) return [];

    return value.flatMap((item) => {
      const result = this.normalizeChunkFindingWithDiagnostics(item, context);
      if (result.finding) return [result.finding];
      this.incrementChunkFindingRejectReason(
        droppedReasons,
        result.rejectReason,
      );
      return [];
    });
  }

  private normalizeGenericChunkFinding(
    item: unknown,
    context: SourceContext,
    droppedReasons?: Record<ChunkFindingRejectReason, number>,
  ): Readonly<{
    section: RequirementsReviewFindingSection;
    finding: UnknownRecord;
  }> | null {
    const record = this.normalizeReviewItemRecord(item);
    const section = this.normalizeFindingCategory(
      record
        ? this.firstString(record, [
            "section",
            "sectionName",
            "section_name",
            "category",
            "type",
            "kind",
            "area",
            "bucket",
            "group",
            "раздел",
            "секция",
            "категория",
            "тип",
          ])
        : null,
    );
    const result = this.normalizeChunkFindingWithDiagnostics(item, context);

    if (!section || section === "questions" || !result.finding) {
      this.incrementChunkFindingRejectReason(
        droppedReasons,
        result.rejectReason,
      );
      return null;
    }

    return { section, finding: result.finding };
  }

  private normalizeChunkQuestionArray(
    value: readonly unknown[] | null,
    context: SourceContext,
  ): readonly UnknownRecord[] {
    if (!value) return [];

    return value.flatMap((item) => {
      const question = this.normalizeQuestion(item, context);
      return question ? [question] : [];
    });
  }

  private firstFindingSectionArray(
    root: UnknownRecord,
    section: RequirementsReviewFindingSection,
  ): readonly unknown[] | null {
    switch (section) {
      case "risks":
        return this.firstArray(root, ["risks", "risk", "threats"]);
      case "ambiguities":
        return this.firstArray(root, [
          "ambiguities",
          "ambiguity",
          "uncertainties",
          "unclearRequirements",
        ]);
      case "contradictions":
        return this.firstArray(root, [
          "contradictions",
          "conflicts",
          "inconsistencies",
        ]);
      case "gaps":
        return this.firstArray(root, [
          "gaps",
          "missingRequirements",
          "missing_rules",
          "missingRules",
        ]);
      case "dependencies":
        return this.firstArray(root, [
          "dependencies",
          "externalDependencies",
          "blockers",
        ]);
      case "nonTestableAreas":
        return this.firstArray(root, [
          "nonTestableAreas",
          "non_testable_areas",
          "nonTestable",
          "untestableAreas",
          "notTestableAreas",
        ]);
      case "criticalChecks":
        return this.firstArray(root, [
          "criticalChecks",
          "critical_checks",
          "checks",
          "qaChecks",
          "criticalScenarios",
          "critical_checklist",
        ]);
    }
  }

  private normalizeRequirementsReviewOutput(
    output: unknown,
    context: SourceContext,
  ): unknown {
    const root = this.resolveReviewOutputRoot(output);
    if (!this.looksLikeReviewRoot(root)) {
      return output;
    }

    const groupedFindings = this.groupGenericFindings(root);

    const normalized: UnknownRecord = {
      taskSummary: this.normalizeTaskSummaryOutput(
        this.firstRecord(root, [
          "taskSummary",
          "task_summary",
          "summary",
          "task",
          "overview",
        ]),
      ),
      executiveSummary: this.truncateNullableText(
        this.firstString(root, [
          "executiveSummary",
          "executive_summary",
          "summaryText",
          "summary_text",
          "overview",
          "conclusion",
        ]) ??
          this.firstString(
            this.firstRecord(root, [
              "taskSummary",
              "task_summary",
              "summary",
              "task",
              "overview",
            ]),
            [
              "executiveSummary",
              "executive_summary",
              "description",
              "coverage",
            ],
          ),
        8_000,
      ),
      risks: this.normalizeFindingArray(
        this.firstArray(root, ["risks", "risk", "threats"]) ??
          groupedFindings.risks,
        context,
      ).slice(0, 40),
      ambiguities: this.normalizeFindingArray(
        this.firstArray(root, [
          "ambiguities",
          "ambiguity",
          "uncertainties",
          "unclearRequirements",
        ]) ?? groupedFindings.ambiguities,
        context,
      ).slice(0, 40),
      contradictions: this.normalizeFindingArray(
        this.firstArray(root, [
          "contradictions",
          "conflicts",
          "inconsistencies",
        ]) ?? groupedFindings.contradictions,
        context,
      ).slice(0, 40),
      gaps: this.normalizeFindingArray(
        this.firstArray(root, [
          "gaps",
          "missingRequirements",
          "missing_rules",
          "missingRules",
        ]) ?? groupedFindings.gaps,
        context,
      ).slice(0, 40),
      dependencies: this.normalizeFindingArray(
        this.firstArray(root, [
          "dependencies",
          "externalDependencies",
          "blockers",
        ]) ?? groupedFindings.dependencies,
        context,
      ).slice(0, 40),
      nonTestableAreas: this.normalizeFindingArray(
        this.firstArray(root, [
          "nonTestableAreas",
          "non_testable_areas",
          "nonTestable",
          "untestableAreas",
          "notTestableAreas",
        ]) ?? groupedFindings.nonTestableAreas,
        context,
      ).slice(0, 40),
      criticalChecks: this.normalizeFindingArray(
        this.firstArray(root, [
          "criticalChecks",
          "critical_checks",
          "checks",
          "qaChecks",
          "criticalScenarios",
          "critical_checklist",
        ]) ?? groupedFindings.criticalChecks,
        context,
      ).slice(0, 60),
      questions: this.normalizeQuestionArray(
        this.firstArray(root, [
          "questions",
          "openQuestions",
          "open_questions",
          "clarifications",
          "clarificationQuestions",
        ]) ?? groupedFindings.questions,
        context,
      ).slice(0, 60),
      reviewAnalyticsFocus:
        this.asRecord(
          root.reviewAnalyticsFocus ??
            root.review_analytics_focus ??
            root.riskBasedFocus ??
            root.risk_based_focus,
        ) ?? null,
    };

    return normalized;
  }

  private resolveReviewOutputRoot(output: unknown): UnknownRecord {
    const record = this.asRecord(output);
    if (!record) return {};

    for (const key of [
      "requirementsReview",
      "requirements_review",
      "review",
      "artifact",
      "result",
      "data",
    ]) {
      const nested = this.asRecord(record[key]);
      if (nested && this.looksLikeReviewRoot(nested)) {
        return nested;
      }
    }

    return record;
  }

  private looksLikeReviewRoot(record: UnknownRecord): boolean {
    return Boolean(
      record.taskSummary ||
      record.task_summary ||
      record.risks ||
      record.ambiguities ||
      record.gaps ||
      record.findings ||
      record.questions ||
      record.criticalChecks ||
      record.critical_checks,
    );
  }

  private normalizeTaskSummaryOutput(
    value: UnknownRecord | null,
  ): UnknownRecord {
    if (!value) {
      return {};
    }

    return {
      title: this.truncateNullableText(
        this.firstString(value, ["title", "name", "feature", "scopeTitle"]),
        240,
      ),
      goal: this.truncateNullableText(
        this.firstString(value, [
          "goal",
          "objective",
          "purpose",
          "description",
        ]),
        1_200,
      ),
      scope: this.normalizeStringArray(
        value?.scope ?? value?.scopes ?? value?.coverageAreas,
      ).slice(0, 24),
      actors: this.normalizeStringArray(
        value?.actors ?? value?.users ?? value?.roles,
      ).slice(0, 24),
      systems: this.normalizeStringArray(
        value?.systems ?? value?.integrations ?? value?.services,
      ).slice(0, 24),
      qaFocus: this.normalizeStringArray(
        value?.qaFocus ?? value?.qa_focus ?? value?.testingFocus,
      ).slice(0, 24),
      coverage: this.truncateNullableText(
        this.firstString(value, [
          "coverage",
          "coverageSummary",
          "coverage_summary",
        ]),
        1_200,
      ),
    };
  }

  private groupGenericFindings(
    root: UnknownRecord,
  ): Record<
    (typeof REQUIREMENTS_REVIEW_SCHEMA_SECTION_KEYS)[number] | "questions",
    readonly unknown[]
  > {
    const grouped: Record<
      (typeof REQUIREMENTS_REVIEW_SCHEMA_SECTION_KEYS)[number] | "questions",
      unknown[]
    > = {
      risks: [],
      ambiguities: [],
      contradictions: [],
      gaps: [],
      dependencies: [],
      nonTestableAreas: [],
      criticalChecks: [],
      questions: [],
    };
    const findings = this.firstArray(root, [
      "findings",
      "items",
      "reviewItems",
      "issues",
    ]);
    if (!findings) return grouped;

    for (const item of findings) {
      const record = this.normalizeReviewItemRecord(item);
      const category = this.normalizeFindingCategory(
        record
          ? this.firstString(record, [
              "category",
              "type",
              "section",
              "kind",
              "area",
              "bucket",
              "group",
            ])
          : null,
      );
      if (!category) {
        continue;
      }
      grouped[category].push(item);
    }

    return grouped;
  }

  private normalizeFindingCategory(
    value: string | null,
  ):
    | (typeof REQUIREMENTS_REVIEW_SCHEMA_SECTION_KEYS)[number]
    | "questions"
    | null {
    const text = (value ?? "").toLowerCase().replace(/[\s_-]+/g, "");
    if (!text) return null;
    if (
      text.includes("question") ||
      text.includes("clarification") ||
      text.includes("вопрос")
    )
      return "questions";
    if (
      text.includes("ambigu") ||
      text.includes("unclear") ||
      text.includes("неоднознач")
    )
      return "ambiguities";
    if (
      text.includes("contrad") ||
      text.includes("conflict") ||
      text.includes("inconsist") ||
      text.includes("противореч")
    )
      return "contradictions";
    if (
      text.includes("depend") ||
      text.includes("blocker") ||
      text.includes("зависим")
    )
      return "dependencies";
    if (
      text.includes("nontestable") ||
      text.includes("untestable") ||
      text.includes("нетест")
    )
      return "nonTestableAreas";
    if (
      text.includes("check") ||
      text.includes("critical") ||
      text.includes("провер")
    )
      return "criticalChecks";
    if (
      text.includes("gap") ||
      text.includes("missing") ||
      text.includes("пробел") ||
      text.includes("отсутств")
    )
      return "gaps";
    if (
      text.includes("risk") ||
      text.includes("threat") ||
      text.includes("риск")
    )
      return "risks";
    return null;
  }

  private normalizeFindingArray(
    value: readonly unknown[] | null,
    context: SourceContext,
  ): readonly UnknownRecord[] {
    if (!value) return [];

    return value.map((item) => {
      const normalized = this.normalizeFinding(item, context);
      if (!normalized) {
        throw new AiOutputError(
          "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
          "AI requirements review finding is missing distinct title, description, impact, action, severity or evidence",
        );
      }
      return normalized;
    });
  }

  private normalizeFinding(
    value: unknown,
    context: SourceContext,
  ): UnknownRecord | null {
    return this.normalizeFindingWithDiagnostics(value, context).finding;
  }

  private normalizeChunkFindingWithDiagnostics(
    value: unknown,
    context: SourceContext,
  ): NormalizedFindingResult {
    const record = this.normalizeReviewItemRecord(value);
    if (!record && typeof value !== "string") {
      return { finding: null, rejectReason: "not_object_or_text" };
    }

    const explicitTitle = record
      ? this.firstDistinctFindingText(
          record,
          this.findingExplicitTitleKeys(),
          [],
        )
      : null;
    const issue = record
      ? this.firstFindingText(record, this.findingChunkIssueKeys())
      : typeof value === "string"
        ? value
        : null;
    const impact = record
      ? this.firstDistinctFindingText(record, this.findingImpactKeys(), [
          issue,
          explicitTitle,
        ])
      : null;
    const action = record
      ? this.firstDistinctFindingText(record, this.findingActionKeys(), [
          issue,
          explicitTitle,
          impact,
        ])
      : null;
    const severity = this.normalizeSeverity(
      record
        ? this.firstExistingValue(record, this.findingSeverityKeys())
        : null,
    );
    const evidence = this.normalizeEvidenceClaims(record, context);

    if (!issue) return { finding: null, rejectReason: "missing_issue" };
    if (!impact) return { finding: null, rejectReason: "missing_impact" };
    if (!action) return { finding: null, rejectReason: "missing_action" };
    if (!severity) return { finding: null, rejectReason: "missing_severity" };
    if (evidence.length === 0)
      return { finding: null, rejectReason: "missing_evidence" };

    return {
      finding: {
        ...(explicitTitle
          ? { title: this.truncateText(explicitTitle, 300) }
          : {}),
        issue: this.truncateText(issue, 4_000),
        impact: this.truncateText(impact, 2_000),
        action: this.truncateText(action, 2_000),
        severity,
        evidence,
      },
      rejectReason: null,
    };
  }

  private normalizeFindingWithDiagnostics(
    value: unknown,
    context: SourceContext,
  ): NormalizedFindingResult {
    const record = this.normalizeReviewItemRecord(value);
    if (!record && typeof value !== "string") {
      return { finding: null, rejectReason: "not_object_or_text" };
    }

    let title = record
      ? this.firstFindingText(record, this.findingTitleKeys())
      : typeof value === "string"
        ? value
        : null;
    const description = record
      ? this.firstDistinctFindingText(record, this.findingDescriptionKeys(), [
          title,
        ])
      : typeof value === "string"
        ? value
        : null;
    const impact = record
      ? this.firstDistinctFindingText(record, this.findingImpactKeys(), [
          title,
          description,
        ])
      : null;
    const action = record
      ? this.firstDistinctFindingText(record, this.findingActionKeys(), [
          title,
          description,
          impact,
        ])
      : null;
    title ??= this.deriveFindingTitleFromText(description ?? impact ?? action);
    const severity = this.normalizeSeverity(
      record
        ? this.firstExistingValue(record, this.findingSeverityKeys())
        : null,
    );
    const evidence = this.normalizeEvidenceClaims(record, context);

    if (!title) return { finding: null, rejectReason: "missing_title" };
    if (!description)
      return { finding: null, rejectReason: "missing_description" };
    if (!impact) return { finding: null, rejectReason: "missing_impact" };
    if (!action) return { finding: null, rejectReason: "missing_action" };
    if (!severity) return { finding: null, rejectReason: "missing_severity" };
    if (evidence.length === 0)
      return { finding: null, rejectReason: "missing_evidence" };

    return {
      finding: {
        title: this.truncateText(title, 300),
        description: this.truncateText(description, 4_000),
        impact: this.truncateText(impact, 2_000),
        action: this.truncateText(action, 2_000),
        severity,
        evidence,
      },
      rejectReason: null,
    };
  }

  private firstFindingText(
    record: UnknownRecord,
    keys: readonly string[],
  ): string | null {
    return this.firstText(record, keys);
  }

  private deriveFindingTitleFromText(value: string | null): string | null {
    if (!value) return null;

    const firstSentence = value
      .split(/(?<=[.!?。])\s+/u)[0]
      ?.replace(/^[-*•\u2022]\s*/, "")
      .trim();

    if (!firstSentence) return null;
    return this.truncateText(firstSentence, 120);
  }

  private firstDistinctFindingText(
    record: UnknownRecord,
    keys: readonly string[],
    used: readonly (string | null)[],
  ): string | null {
    const direct = this.firstText(record, keys);
    if (direct && !this.isEquivalentHumanCopy(direct, used)) return direct;

    return this.firstPatternMatchedHumanText(record, keys, used);
  }

  private firstPatternMatchedHumanText(
    record: UnknownRecord,
    keys: readonly string[],
    used: readonly (string | null)[],
  ): string | null {
    const normalizedKeys = keys.map((key) => this.normalizeRecordKey(key));

    for (const [candidateKey, value] of Object.entries(record)) {
      const normalizedCandidate = this.normalizeRecordKey(candidateKey);
      if (!normalizedKeys.some((key) => normalizedCandidate.includes(key)))
        continue;
      if (this.isNonHumanTextCarrierKey(candidateKey)) continue;

      const text = this.coerceHumanText(value);
      if (text && !this.isEquivalentHumanCopy(text, used)) return text;
    }

    return null;
  }

  private isEquivalentHumanCopy(
    value: string,
    used: readonly (string | null)[],
  ): boolean {
    const normalized = this.normalizeComparableHumanCopy(value);
    if (!normalized) return false;

    return used.some((item) => {
      const comparable = item ? this.normalizeComparableHumanCopy(item) : "";
      return comparable.length > 0 && comparable === normalized;
    });
  }

  private normalizeComparableHumanCopy(value: string): string {
    return value
      .replace(/\s+/g, " ")
      .replace(/[.。!?;:]+$/g, "")
      .trim()
      .toLocaleLowerCase("ru-RU");
  }

  private findingExplicitTitleKeys(): readonly string[] {
    return [
      "title",
      "name",
      "headline",
      "label",
      "issueTitle",
      "issue_title",
      "problemTitle",
      "problem_title",
      "riskTitle",
      "risk_title",
      "gapTitle",
      "gap_title",
      "ambiguityTitle",
      "ambiguity_title",
      "contradictionTitle",
      "contradiction_title",
      "dependencyTitle",
      "dependency_title",
      "checkTitle",
      "check_title",
      "findingTitle",
      "finding_title",
      "shortTitle",
      "short_title",
      "itemTitle",
      "item_title",
      "заголовок",
      "название",
      "тема",
    ];
  }

  private findingChunkIssueKeys(): readonly string[] {
    return [
      "issue",
      "issueText",
      "issue_text",
      "issueSummary",
      "issue_summary",
      "problem",
      "problemText",
      "problem_text",
      "problemSummary",
      "problem_summary",
      "finding",
      "findingText",
      "finding_text",
      "findingSummary",
      "finding_summary",
      "findingDescription",
      "finding_description",
      "description",
      "details",
      "detail",
      "summary",
      "whatIsWrong",
      "what_is_wrong",
      "body",
      "analysis",
      "observation",
      "context",
      "contextDescription",
      "context_description",
      "requirementGap",
      "requirement_gap",
      "requirementIssue",
      "requirement_issue",
      "missingRequirement",
      "missing_requirement",
      "missingRule",
      "missing_rule",
      "unclearRequirement",
      "unclear_requirement",
      "testabilityIssue",
      "testability_issue",
      "risk",
      "gap",
      "ambiguity",
      "contradiction",
      "conflict",
      "dependency",
      "check",
      "criticalCheck",
      "critical_check",
      "criticalScenario",
      "critical_scenario",
      "nonTestableArea",
      "non_testable_area",
      "concern",
      "reviewFinding",
      "review_finding",
      ...this.findingExplicitTitleKeys(),
      "описание",
      "детали",
      "обоснование",
      "причина",
      "контекст",
      "чтоНеТак",
      "что_не_так",
      "проблема",
      "риск",
      "пробел",
      "замечание",
      "находка",
    ];
  }

  private findingTitleKeys(): readonly string[] {
    return [
      "title",
      "name",
      "headline",
      "label",
      "issueTitle",
      "issue_title",
      "problemTitle",
      "problem_title",
      "riskTitle",
      "risk_title",
      "gapTitle",
      "gap_title",
      "ambiguityTitle",
      "ambiguity_title",
      "contradictionTitle",
      "contradiction_title",
      "dependencyTitle",
      "dependency_title",
      "checkTitle",
      "check_title",
      "findingTitle",
      "finding_title",
      "shortTitle",
      "short_title",
      "itemTitle",
      "item_title",
      "issue",
      "issueText",
      "issue_text",
      "issueSummary",
      "issue_summary",
      "problem",
      "problemText",
      "problem_text",
      "problemSummary",
      "problem_summary",
      "finding",
      "findingName",
      "finding_name",
      "findingSummary",
      "finding_summary",
      "concern",
      "concernTitle",
      "concern_title",
      "risk",
      "gap",
      "ambiguity",
      "contradiction",
      "dependency",
      "check",
      "criticalCheck",
      "critical_check",
      "criticalScenario",
      "critical_scenario",
      "nonTestableArea",
      "non_testable_area",
      "requirementIssue",
      "requirement_issue",
      "reviewFinding",
      "review_finding",
      "заголовок",
      "название",
      "тема",
      "проблема",
      "риск",
      "пробел",
      "замечание",
      "находка",
    ];
  }

  private findingDescriptionKeys(): readonly string[] {
    return [
      "description",
      "details",
      "detail",
      "summary",
      "whatIsWrong",
      "what_is_wrong",
      "body",
      "analysis",
      "observation",
      "findingText",
      "finding_text",
      "findingSummary",
      "finding_summary",
      "issueText",
      "issue_text",
      "issueSummary",
      "issue_summary",
      "requirementGap",
      "requirement_gap",
      "requirementIssue",
      "requirement_issue",
      "problemDescription",
      "problem_description",
      "issueDescription",
      "issue_description",
      "findingDescription",
      "finding_description",
      "riskDescription",
      "risk_description",
      "gapDescription",
      "gap_description",
      "ambiguityDescription",
      "ambiguity_description",
      "contradictionDescription",
      "contradiction_description",
      "dependencyDescription",
      "dependency_description",
      "testabilityIssue",
      "testability_issue",
      "missingRequirement",
      "missing_requirement",
      "missingRule",
      "missing_rule",
      "unclearRequirement",
      "unclear_requirement",
      "contradiction",
      "conflict",
      "rationale",
      "reason",
      "why",
      "context",
      "contextDescription",
      "context_description",
      "описание",
      "детали",
      "обоснование",
      "причина",
      "контекст",
      "чтоНеТак",
      "что_не_так",
    ];
  }

  private findingImpactKeys(): readonly string[] {
    return [
      "impact",
      "impacts",
      "businessImpact",
      "business_impact",
      "qaImpact",
      "qa_impact",
      "testingImpact",
      "testing_impact",
      "testabilityImpact",
      "testability_impact",
      "releaseImpact",
      "release_impact",
      "testImpact",
      "test_impact",
      "userImpact",
      "user_impact",
      "customerImpact",
      "customer_impact",
      "riskImpact",
      "risk_impact",
      "potentialImpact",
      "potential_impact",
      "possibleImpact",
      "possible_impact",
      "impactAnalysis",
      "impact_analysis",
      "riskAssessment",
      "risk_assessment",
      "businessRisk",
      "business_risk",
      "qaRisk",
      "qa_risk",
      "productRisk",
      "product_risk",
      "userRisk",
      "user_risk",
      "customerRisk",
      "customer_risk",
      "testRisk",
      "test_risk",
      "qualityRisk",
      "quality_risk",
      "releaseRisk",
      "release_risk",
      "regressionRisk",
      "regression_risk",
      "defectRisk",
      "defect_risk",
      "failureRisk",
      "failure_risk",
      "whyItMatters",
      "why_it_matters",
      "whyImportant",
      "why_important",
      "ifUnresolved",
      "if_unresolved",
      "value",
      "preventedFailure",
      "prevented_failure",
      "failureMode",
      "failure_mode",
      "badOutcome",
      "bad_outcome",
      "consequence",
      "consequences",
      "businessConsequence",
      "business_consequence",
      "userConsequence",
      "user_consequence",
      "testingConsequence",
      "testing_consequence",
      "releaseConsequence",
      "release_consequence",
      "risk",
      "risks",
      "rationale",
      "reason",
      "why",
      "влияние",
      "эффект",
      "последствия",
      "последствие",
      "риск",
      "риски",
      "бизнесРиск",
      "qaРиск",
      "почемуВажно",
      "почему_важно",
      "чтоБудетПлохо",
      "что_будет_плохо",
    ];
  }

  private findingActionKeys(): readonly string[] {
    return [
      "action",
      "actions",
      "nextAction",
      "next_action",
      "recommendedAction",
      "recommended_action",
      "recommendedActions",
      "recommended_actions",
      "suggestedAction",
      "suggested_action",
      "suggestedActions",
      "suggested_actions",
      "recommendation",
      "recommendations",
      "whatToDo",
      "what_to_do",
      "qaAction",
      "qa_action",
      "pmAction",
      "pm_action",
      "analystAction",
      "analyst_action",
      "ownerAction",
      "owner_action",
      "requiredDecision",
      "required_decision",
      "decisionRequired",
      "decision_required",
      "requiredAction",
      "required_action",
      "suggestedFix",
      "suggested_fix",
      "fix",
      "resolution",
      "remediation",
      "proposal",
      "expectedBehavior",
      "expected_behavior",
      "decision",
      "decisionNeeded",
      "decision_needed",
      "neededDecision",
      "needed_decision",
      "expectedDecision",
      "expected_decision",
      "pmDecision",
      "pm_decision",
      "nextStep",
      "next_step",
      "nextSteps",
      "next_steps",
      "recommendedNextStep",
      "recommended_next_step",
      "recommendedNextSteps",
      "recommended_next_steps",
      "followUp",
      "follow_up",
      "followUpAction",
      "follow_up_action",
      "clarificationNeeded",
      "clarification_needed",
      "requiredClarification",
      "required_clarification",
      "clarificationRequest",
      "clarification_request",
      "mustClarify",
      "must_clarify",
      "acceptanceCriterion",
      "acceptance_criterion",
      "acceptanceCriteria",
      "acceptance_criteria",
      "expectedResult",
      "expected_result",
      "testDesignAction",
      "test_design_action",
      "testAction",
      "test_action",
      "qaNextStep",
      "qa_next_step",
      "mitigation",
      "mitigations",
      "requirementUpdate",
      "requirement_update",
      "specUpdate",
      "spec_update",
      "definitionNeeded",
      "definition_needed",
      "todo",
      "действие",
      "действия",
      "следующийШаг",
      "следующий_шаг",
      "следующиеШаги",
      "следующие_шаги",
      "рекомендация",
      "рекомендации",
      "решение",
      "нужноРешить",
      "нужно_решить",
      "нужноУточнить",
      "нужно_уточнить",
      "уточнение",
      "исправление",
    ];
  }

  private findingSeverityKeys(): readonly string[] {
    return [
      "severity",
      "severityLabel",
      "severity_label",
      "priority",
      "priorityLabel",
      "priority_label",
      "priorityLevel",
      "priority_level",
      "riskSeverity",
      "risk_severity",
      "rating",
      "grade",
      "level",
      "criticality",
      "importance",
      "riskLevel",
      "risk_level",
      "impactLevel",
      "impact_level",
      "weight",
      "rank",
      "серьезность",
      "серьёзность",
      "критичность",
      "важность",
      "приоритет",
      "уровень",
    ];
  }

  private normalizeQuestionArray(
    value: readonly unknown[] | null,
    context: SourceContext,
  ): readonly UnknownRecord[] {
    if (!value) return [];

    return value.map((item) => {
      const normalized = this.normalizeQuestion(item, context);
      if (!normalized) {
        throw new AiOutputError(
          "AI_REQUIREMENTS_REVIEW_SCHEMA_INVALID",
          "AI requirements review question is missing distinct question, rationale or evidence",
        );
      }
      return normalized;
    });
  }

  private normalizeQuestion(
    value: unknown,
    context: SourceContext,
  ): UnknownRecord | null {
    const record = this.normalizeReviewItemRecord(value);
    const question = record
      ? this.firstText(record, [
          "question",
          "title",
          "name",
          "issue",
          "clarification",
          "openQuestion",
          "open_question",
          "questionText",
          "question_text",
          "вопрос",
          "уточнение",
        ])
      : typeof value === "string"
        ? value
        : null;
    const rationale = record
      ? this.firstText(record, [
          "rationale",
          "description",
          "reason",
          "details",
          "detail",
          "why",
          "whyItMatters",
          "why_it_matters",
          "whyImportant",
          "why_important",
          "impact",
          "обоснование",
          "причина",
          "описание",
          "почемуВажно",
          "почему_важно",
        ])
      : typeof value === "string"
        ? value
        : null;
    const evidence = this.normalizeEvidenceClaims(record, context);

    if (!question || !rationale || evidence.length === 0) {
      return null;
    }

    return {
      question: this.truncateText(question, 1_000),
      rationale: this.truncateText(rationale, 3_000),
      evidence,
    };
  }

  private normalizeEvidenceClaims(
    record: UnknownRecord | null,
    context: SourceContext,
  ): readonly UnknownRecord[] {
    const evidenceCarrierValues = record
      ? [
          this.recordValue(record, "evidenceId"),
          this.recordValue(record, "evidence_id"),
          this.recordValue(record, "evidenceID"),
          this.recordValue(record, "evidenceIds"),
          this.recordValue(record, "evidence_ids"),
          this.recordValue(record, "evidenceIDs"),
          this.recordValue(record, "evidenceSegmentId"),
          this.recordValue(record, "evidence_segment_id"),
          this.recordValue(record, "evidenceSegmentIds"),
          this.recordValue(record, "evidence_segment_ids"),
          this.recordValue(record, "evidenceKey"),
          this.recordValue(record, "evidence_key"),
          this.recordValue(record, "evidenceKeys"),
          this.recordValue(record, "evidence_keys"),
          this.recordValue(record, "evidence"),
          this.recordValue(record, "evidences"),
          this.recordValue(record, "evidenceRefs"),
          this.recordValue(record, "evidence_refs"),
          this.recordValue(record, "evidenceReferences"),
          this.recordValue(record, "evidence_references"),
          this.recordValue(record, "evidenceReference"),
          this.recordValue(record, "supportingEvidence"),
          this.recordValue(record, "supporting_evidence"),
          this.recordValue(record, "supportingEvidenceIds"),
          this.recordValue(record, "supporting_evidence_ids"),
          this.recordValue(record, "supportingEvidenceRefs"),
          this.recordValue(record, "supporting_evidence_refs"),
          this.recordValue(record, "sourceEvidence"),
          this.recordValue(record, "source_evidence"),
          this.recordValue(record, "sourceEvidenceIds"),
          this.recordValue(record, "source_evidence_ids"),
          this.recordValue(record, "sourceEvidenceRefs"),
          this.recordValue(record, "source_evidence_refs"),
          this.recordValue(record, "evidenceSourceIds"),
          this.recordValue(record, "evidence_source_ids"),
          this.recordValue(record, "sourceRefs"),
          this.recordValue(record, "source_refs"),
          this.recordValue(record, "sourceReferences"),
          this.recordValue(record, "source_references"),
          this.recordValue(record, "sources"),
          this.recordValue(record, "refs"),
          this.recordValue(record, "ids"),
          this.recordValue(record, "proof"),
          this.recordValue(record, "proofs"),
          this.recordValue(record, "citation"),
          this.recordValue(record, "citations"),
          this.recordValue(record, "reference"),
          this.recordValue(record, "references"),
          this.recordValue(record, "доказательство"),
          this.recordValue(record, "доказательства"),
          this.recordValue(record, "источник"),
          this.recordValue(record, "источники"),
        ]
      : [];

    const seen = new Set<string>();
    return evidenceCarrierValues
      .flatMap((value) => this.extractEvidenceIdCandidates(value, context))
      .map((evidenceId) => this.normalizeEvidenceId(evidenceId, context))
      .filter((evidenceId) => {
        if (!evidenceId || seen.has(evidenceId)) return false;
        seen.add(evidenceId);
        return true;
      })
      .slice(0, 12)
      .map((evidenceId) => ({ evidenceId }));
  }

  private extractEvidenceIdCandidates(
    value: unknown,
    context: SourceContext,
    depth = 0,
  ): readonly string[] {
    if (value === null || value === undefined || depth > 5) {
      return [];
    }

    if (typeof value === "string") {
      const knownIds = this.knownEvidenceIdsInText(value, context);
      return knownIds.length > 0 ? knownIds : [value];
    }

    if (typeof value === "number" || typeof value === "boolean") {
      return [String(value)];
    }

    if (Array.isArray(value)) {
      return this.unique(
        value.flatMap((item) =>
          this.extractEvidenceIdCandidates(item, context, depth + 1),
        ),
      );
    }

    const record = this.asRecord(value);
    if (!record) {
      return [];
    }

    const direct = [
      "evidenceId",
      "evidence_id",
      "evidenceID",
      "id",
      "ref",
      "reference",
      "referenceId",
      "reference_id",
      "segmentId",
      "segment_id",
      "evidenceSegmentId",
      "evidence_segment_id",
      "citationId",
      "citation_id",
      "key",
      "sourceEvidenceId",
      "source_evidence_id",
      "value",
    ].flatMap((key) =>
      this.extractEvidenceIdCandidates(
        this.recordValue(record, key),
        context,
        depth + 1,
      ),
    );

    const nested = [
      "ids",
      "refs",
      "references",
      "items",
      "segments",
      "segmentIds",
      "segment_ids",
      "segmentRefs",
      "segment_refs",
      "segmentReferences",
      "segment_references",
      "evidence",
      "evidenceIds",
      "evidence_ids",
      "evidenceRefs",
      "evidence_refs",
      "evidenceSegmentIds",
      "evidence_segment_ids",
      "evidenceKeys",
      "evidence_keys",
      "sourceRefs",
      "source_refs",
      "sourceReferences",
      "source_references",
      "sources",
      "citations",
      "citationIds",
      "citation_ids",
    ].flatMap((key) =>
      this.extractEvidenceIdCandidates(
        this.recordValue(record, key),
        context,
        depth + 1,
      ),
    );

    const mentionedKnownIds = this.knownEvidenceIdsInText(
      this.safeJsonText(record) ?? "",
      context,
    );

    return this.unique([...direct, ...nested, ...mentionedKnownIds]);
  }

  private knownEvidenceIdsInText(
    value: string,
    context: SourceContext,
  ): readonly string[] {
    const text = value.trim();
    if (!text) return [];

    return context.evidenceSegments
      .map((segment) => segment.evidenceId)
      .filter((evidenceId) => text.includes(evidenceId));
  }

  private normalizeEvidenceId(value: string, context: SourceContext): string {
    const text = value.trim();
    const knownEvidenceIds = context.evidenceSegments
      .map((segment) => segment.evidenceId)
      .sort((left, right) => right.length - left.length);
    const exact = knownEvidenceIds.find((evidenceId) => evidenceId === text);
    if (exact) return exact;

    return (
      knownEvidenceIds.find((evidenceId) => text.includes(evidenceId)) ?? text
    );
  }

  private normalizeReviewItemRecord(value: unknown): UnknownRecord | null {
    const record = this.asRecord(value);
    if (!record) return null;

    for (const key of [
      "finding",
      "findingDetails",
      "finding_details",
      "reviewItem",
      "review_item",
      "item",
      "payload",
      "issueDetails",
      "issue_details",
      "problemDetails",
      "problem_details",
      "content",
      "data",
      "fields",
      "attributes",
      "review",
      "claim",
      "issue",
      "problem",
      "findingObject",
      "finding_object",
    ]) {
      const nested = this.asRecord(this.recordValue(record, key));
      if (nested && this.looksLikeReviewItemRecord(nested)) {
        return { ...record, ...nested };
      }
    }

    return record;
  }

  private looksLikeReviewItemRecord(record: UnknownRecord): boolean {
    return [
      "title",
      "headline",
      "issue",
      "issueSummary",
      "issue_summary",
      "issueText",
      "issue_text",
      "problem",
      "problemSummary",
      "problem_summary",
      "finding",
      "findingSummary",
      "finding_summary",
      "risk",
      "gap",
      "ambiguity",
      "contradiction",
      "dependency",
      "check",
      "context",
      "description",
      "details",
      "summary",
      "impact",
      "businessImpact",
      "qaImpact",
      "action",
      "recommendedAction",
      "recommended_action",
      "suggestedAction",
      "suggested_action",
      "recommendation",
      "severity",
      "priority",
      "evidence",
      "evidenceId",
      "evidenceIds",
      "question",
      "rationale",
      "recommendation",
      "recommendations",
      "nextSteps",
      "next_steps",
      "riskAssessment",
      "risk_assessment",
      "priorityLabel",
      "priority_label",
      "evidenceRefs",
      "evidence_refs",
      "evidenceSegmentIds",
      "evidence_segment_ids",
      "evidenceKeys",
      "evidence_keys",
      "evidenceIds",
      "evidence_ids",
    ].some((key) => this.recordValue(record, key) !== undefined);
  }

  private firstText(
    record: UnknownRecord | null,
    keys: readonly string[],
  ): string | null {
    for (const key of keys) {
      const text = this.coerceHumanText(this.recordValue(record, key));
      if (text) return text;
    }

    return null;
  }

  private firstExistingValue(
    record: UnknownRecord | null,
    keys: readonly string[],
  ): unknown {
    for (const key of keys) {
      const value = this.recordValue(record, key);
      if (value !== undefined && value !== null) return value;
    }

    return null;
  }

  private coerceHumanText(value: unknown, depth = 0): string | null {
    if (value === null || value === undefined || depth > 4) {
      return null;
    }

    if (typeof value === "string") {
      const text = value.replace(/\s+/g, " ").trim();
      return text || null;
    }

    if (typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }

    if (Array.isArray(value)) {
      const joined = this.unique(
        value
          .map((item) => this.coerceHumanText(item, depth + 1))
          .filter((item): item is string => Boolean(item)),
      ).join("; ");
      return joined || null;
    }

    const record = this.asRecord(value);
    if (!record) {
      return null;
    }

    const direct = this.firstString(record, [
      "text",
      "value",
      "label",
      "title",
      "name",
      "summary",
      "description",
      "details",
      "detail",
      "body",
      "analysis",
      "observation",
      "rationale",
      "reason",
      "impact",
      "businessImpact",
      "qaImpact",
      "action",
      "recommendation",
      "decision",
      "question",
      "message",
      "content",
      "body",
      "analysis",
      "observation",
    ]);
    if (direct) return direct;

    const joined = this.unique(
      Object.entries(record)
        .filter(([key]) => !this.isNonHumanTextCarrierKey(key))
        .map(([, item]) => this.coerceHumanText(item, depth + 1))
        .filter((item): item is string => Boolean(item)),
    ).join("; ");

    return joined || null;
  }

  private isNonHumanTextCarrierKey(key: string): boolean {
    const normalized = this.normalizeRecordKey(key);
    return (
      normalized.includes("evidence") ||
      normalized.includes("source") ||
      normalized.includes("href") ||
      normalized.includes("url") ||
      normalized === "id" ||
      normalized === "ref" ||
      normalized === "refs" ||
      normalized === "reference" ||
      normalized === "references" ||
      normalized === "metadata" ||
      normalized === "meta" ||
      normalized === "section" ||
      normalized === "category" ||
      normalized === "type" ||
      normalized === "kind"
    );
  }

  private safeJsonText(value: unknown): string | null {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }

  private recordValue(record: UnknownRecord | null, key: string): unknown {
    if (!record) return undefined;
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      return record[key];
    }

    const normalizedKey = this.normalizeRecordKey(key);
    const matchingKey = Object.keys(record).find(
      (candidate) => this.normalizeRecordKey(candidate) === normalizedKey,
    );

    return matchingKey ? record[matchingKey] : undefined;
  }

  private normalizeRecordKey(key: string): string {
    return key.toLocaleLowerCase("ru-RU").replace(/[\s_\-]+/g, "");
  }

  private firstRecord(
    record: UnknownRecord | null,
    keys: readonly string[],
  ): UnknownRecord | null {
    for (const key of keys) {
      const value = this.recordValue(record, key);
      const child = this.asRecord(value);
      if (child) return child;
    }
    return null;
  }

  private firstArray(
    record: UnknownRecord | null,
    keys: readonly string[],
  ): readonly unknown[] | null {
    for (const key of keys) {
      const value = this.recordValue(record, key);
      if (Array.isArray(value)) return value;
    }
    return null;
  }

  private firstString(
    record: UnknownRecord | null,
    keys: readonly string[],
  ): string | null {
    for (const key of keys) {
      const value = this.recordValue(record, key);
      if (typeof value === "string" && value.trim()) return value.trim();
      if (typeof value === "number" || typeof value === "boolean")
        return String(value);
    }
    return null;
  }

  private normalizeStringArray(value: unknown): readonly string[] {
    if (Array.isArray(value)) {
      return value
        .flatMap((item) => this.normalizeStringArray(item))
        .map((item) => this.truncateText(item, 320))
        .filter(Boolean);
    }
    if (typeof value === "string") {
      return value
        .split(/\n|;|•|\u2022/g)
        .map((item) => item.replace(/^[-*]\s*/, "").trim())
        .filter(Boolean)
        .map((item) => this.truncateText(item, 320));
    }
    if (typeof value === "number" || typeof value === "boolean") {
      return [String(value)];
    }
    const record = this.asRecord(value);
    if (record) {
      return this.normalizeStringArray(
        this.firstString(record, [
          "title",
          "name",
          "value",
          "text",
          "description",
        ]),
      );
    }
    return [];
  }

  private normalizeSeverity(
    value: unknown,
  ): "low" | "medium" | "high" | "critical" | null {
    if (typeof value === "number" && Number.isFinite(value)) {
      if (value <= 0) return "critical";
      if (value === 1) return "high";
      if (value === 2) return "medium";
      return "low";
    }

    const text = this.coerceHumanText(value)?.toLowerCase().trim() ?? "";
    if (!text) return null;
    if (
      /\b(p0|s0|sev0|severity0)\b|critical|blocker|fatal|highest|urgent|mustfix|must-have|must have|обязательн|критич|блок|фатал/.test(
        text,
      )
    )
      return "critical";
    if (
      /\b(p1|s1|sev1|severity1)\b|high|major|severe|important|must|should|высок|серь[её]з|важн/.test(
        text,
      )
    )
      return "high";
    if (
      /\b(p2|s2|sev2|severity2|med)\b|medium|normal|moderate|mid|standard|средн|обычн/.test(
        text,
      )
    )
      return "medium";
    if (
      /\b(p3|p4|s3|s4|sev3|sev4|severity3|severity4)\b|low|minor|trivial|optional|nice-to-have|nice to have|низк|мал|минор|желательн/.test(
        text,
      )
    )
      return "low";
    return null;
  }

  private asRecord(value: unknown): UnknownRecord | null {
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as UnknownRecord)
      : null;
  }

  private truncateText(value: string, max: number): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    return normalized.length <= max
      ? normalized
      : `${normalized.slice(0, max - 3)}...`;
  }

  private truncateNullableText(
    value: string | null,
    max: number,
  ): string | null {
    return value === null ? null : this.truncateText(value, max);
  }
}
