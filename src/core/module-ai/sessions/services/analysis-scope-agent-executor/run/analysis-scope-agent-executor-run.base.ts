import { Injectable } from "@nestjs/common";

import { AnalysisAgentPlannerService } from "../../../../agent/services/analysis-agent-planner/analysis-agent-planner.service";
import { AnalysisAgentPolicyService } from "../../../../agent/services/analysis-agent-policy/analysis-agent-policy.service";
import { AnalysisAgentReasoningRuntimeService } from "../../../../agent/services/analysis-agent-reasoning-runtime/analysis-agent-reasoning-runtime.service";
import { AnalysisAgentToolRegistryService } from "../../../../agent/services/analysis-agent-tool-registry/analysis-agent-tool-registry.service";
import type {
  AnalysisAgentDecision,
  AnalysisAgentGoal,
  AnalysisAgentObservation,
  AnalysisAgentPlanStep,
  AnalysisAgentReasoningMemory,
  AnalysisAgentRuntimeState,
  AnalysisAgentRunSummary,
  AnalysisAgentToolDescriptor,
  AnalysisAgentToolName,
} from "../../../../agent/types/analysis-agent/analysis-agent.types";
import type { AiOutboundAnonymizationAuditRecord } from "../../../../analysis/types/ai-prompt-anonymization/ai-prompt-anonymization.types";
import type { RequirementsReviewArtifact } from "../../../../analysis/types/requirements-review/requirements-review.types";
import type { TestCasesArtifact } from "../../../../analysis/types/test-cases/test-cases.types";
import type { SourceContext } from "../../../../context/types/source-context/model/source-context.types";
import type { VlmVisualPreview } from "../../../../vlm/services/vlm-context-enrichment/vlm-context-enrichment.service";
import { AnalysisDocumentationDraftService } from "../../../../documentation/services/analysis-documentation-draft/analysis-documentation-draft.service";
import { AnalysisWikiPublicationService } from "../../../../documentation/services/analysis-wiki-publication/analysis-wiki-publication.service";
import type { AnalysisDocumentationArtifact } from "../../../../documentation/types/analysis-documentation/analysis-documentation.types";
import type { AnalysisScopeContextSnapshot } from "../../../../context/types/analysis-context-collection/analysis-context-collection.types";
import { AnalysisTemplateTopologyResolverService } from "../../../../templates/services/analysis-template-topology-resolver/analysis-template-topology-resolver.service";
import type { AnalysisTemplatePromptContext } from "../../../../templates/types/analysis-template-topology/analysis-template-topology.types";
import { ProgressEventFactoryService } from "../../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { DomainValidationError } from "../../../../../../shared/errors/exceptions/validation/validation.error";
import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { TrackerAnalysisTaskPublicationService } from "../../../../../module-tracker/analysis-tasks/services/tracker-analysis-task-publication/tracker-analysis-task-publication.service";
import { TmsPublicationService } from "../../../../../module-test-management/tms-boundary/services/tms-publication/tms-publication.service";
import type { TmsPublicationReceipt } from "../../../../../module-test-management/tms-boundary/types/tms-publication/tms-publication.types";
import { AnalysisMode } from "../../../types/analysis-mode/analysis-mode";
import type {
  AnalysisScopeAcquisitionResult,
  AnalysisScopeExecutionOptions,
  AnalysisScopeExecutionResult,
  AnalysisScopeGeneratedArtifacts,
  AnalysisScopePlan,
} from "../../../types/analysis-scope/analysis-scope.types";
import type { AnalysisSessionRecord } from "../../../types/analysis-session/analysis-session.types";
import { AnalysisSessionStatus } from "../../../types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../../types/analysis-stage/analysis-stage";
import { AnalysisSessionsRepository } from "../../../repositories/analysis-sessions/analysis-sessions.repository";
import { AnalysisAgentBrowserSessionService } from "../../analysis-agent-browser-session/analysis-agent-browser-session.service";
import { AnalysisScopeAcquisitionService } from "../../analysis-scope-acquisition/analysis-scope-acquisition.service";
import { AnalysisScopeArtifactGenerationService } from "../../analysis-scope-artifact-generation/analysis-scope-artifact-generation.service";
import type { ProgressPayload } from "../../../../../../sub-modules/progress/events/types/progress-event/progress-event.types";
import type {
  AnalysisScopeCheckpointPayload,
  AnalysisScopeCheckpointRecord,
} from "../../../types/analysis-scope-checkpoint/analysis-scope-checkpoint.types";

type AgentStepExecutionResult = Readonly<{
  observation: AnalysisAgentObservation;
  acquisition?: AnalysisScopeAcquisitionResult;
  artifacts?: AnalysisScopeGeneratedArtifacts;
  documentation?: AnalysisDocumentationArtifact;
  tmsPublication?: TmsPublicationReceipt | null;
  visualPreviews?: readonly VlmVisualPreview[];
}>;

type RestoredAgentExecutionState = Readonly<{
  acquisition: AnalysisScopeAcquisitionResult | null;
  artifacts: AnalysisScopeGeneratedArtifacts | null;
  documentation: AnalysisDocumentationArtifact | null;
  tmsPublication: TmsPublicationReceipt | null;
  visualPreviews: readonly VlmVisualPreview[];
}>;

type BrowserWalkthroughTask = Readonly<{
  key: string;
  title: string | null;
  status: string | null;
  issueType: string | null;
  descriptionChars: number;
  commentsCount: number;
  attachmentsCount: number;
  historySignalsCount: number;
  linksCount: number;
}>;

type BrowserWalkthroughDocument = Readonly<{
  sourceId: string;
  trackerKey: string;
  sourceKind: string;
  url: string;
  contentFamily: string;
  readerToolName: string;
  text: string;
}>;

type AgentProgressActionItem = Readonly<{
  title: string;
  detail: string | null;
  status: "pending" | "running" | "completed";
  kind: string;
}>;
import { AnalysisScopeAgentExecutorServiceRuntimeBase } from "../runtime/analysis-scope-agent-executor-runtime.base";

export abstract class AnalysisScopeAgentExecutorServiceRunBase extends AnalysisScopeAgentExecutorServiceRuntimeBase {
  async execute(
    session: AnalysisSessionRecord,
    options: AnalysisScopeExecutionOptions,
    plan: AnalysisScopePlan,
  ): Promise<AnalysisScopeExecutionResult> {
    const goal = this.createGoal(session, options, plan);
    const agentPlan = this.planner.createInitialPlan(goal);
    const startedAt = new Date().toISOString();
    const checkpoints = await this.checkpoints.findScope(
      session.sessionId,
      plan.scopeId,
    );
    const restored = this.restoreExecutionState(checkpoints);
    const observations: AnalysisAgentObservation[] = [];
    let acquisition = restored.acquisition;
    let artifacts = restored.artifacts;
    let documentation = restored.documentation;
    let tmsPublication = restored.tmsPublication;

    if (restored.visualPreviews.length > 0) {
      this.rememberVlmVisualPreviews(
        session.sessionId,
        plan.scopeId,
        restored.visualPreviews,
      );
    }

    await this.publisher.publish(session.sessionId, this.events.analysisScopeStarted(plan));
    await this.publisher.publish(session.sessionId, this.events.agentRunStarted({
      ...this.scopePayload(goal),
      plannedStepsCount: agentPlan.steps.length,
      modelMode: goal.modelSelection.mode,
      modelId: goal.modelSelection.modelId,
      templateCode: goal.template.code,
      resumedCheckpointsCount: checkpoints.size,
    }));
    const stepBudget = this.policy.resolveStepBudget(
      agentPlan.steps.length,
      this.config.analysisAgent.maxSteps,
    );
    this.logger.info("Analysis agent run started", {
      module: "core/module-ai/agent",
      operation: "agent_run",
      sessionId: session.sessionId,
      scopeId: plan.scopeId,
      scopeIndex: plan.scopeIndex,
      rootKey: plan.root.key,
      mode: options.mode,
      modelExecutionMode: options.modelSelection.mode,
      selectedModelId: options.modelSelection.modelId,
      templateCode: options.template.code,
      plannedStepsCount: agentPlan.steps.length,
      configuredMaxSteps: this.config.analysisAgent.maxSteps,
      effectiveMaxSteps: stepBudget,
      resumedCheckpointsCount: checkpoints.size,
      availableTools: this.tools.list().map((tool) => ({
        name: tool.name,
        actionKind: tool.actionKind,
        safetyLevel: tool.safetyLevel,
        mutatesExternalState: tool.mutatesExternalState,
        provider: tool.provider,
        capability: tool.capability,
        agentTool: tool.agentTool,
        mcpServer: tool.mcpServer,
        externalToolNames: tool.externalToolNames.join(","),
      })),
    });
    await this.prewarmAgentBrowser(session, plan, goal);

    try {
      for (const step of agentPlan.steps) {
        this.policy.assertStepBudget(
          observations.length,
          stepBudget,
          goal,
        );
        const descriptor = this.tools.get(step.toolName);
        this.policy.assertStepAllowed(goal, step, descriptor);

        const restoredStep = checkpoints.get(step.toolName);
        if (restoredStep?.status === "completed") {
          const observation = this.restoredObservation(step, restoredStep);
          observations.push(observation);
          await this.publisher.publish(
            session.sessionId,
            this.events.agentStepCompleted(this.stageFor(step), {
              ...this.stepPayload(goal, step),
              ...this.toolDescriptorPayload(descriptor),
              ...observation.metrics,
              stopReason: observation.stopReason ?? null,
            }),
          );
          this.logger.info("Analysis agent step restored from checkpoint", {
            module: "core/module-ai/agent",
            operation: "agent_step_resume",
            sessionId: session.sessionId,
            scopeId: plan.scopeId,
            scopeIndex: plan.scopeIndex,
            rootKey: plan.root.key,
            stepId: step.stepId,
            stepOrder: step.order,
            toolName: step.toolName,
            checkpointUpdatedAt: restoredStep.updatedAt,
          });
          if (this.planner.shouldSkipRemainingSteps(observation)) {
            break;
          }
          continue;
        }

        const decision = await this.reasoningRuntime.decide({
          goal,
          step,
          descriptor,
          observations,
          runtimeState: this.runtimeState(acquisition, artifacts, documentation),
          availableTools: this.tools.list(),
        });
        this.agentBrowser.setAction(session.sessionId, this.decisionAction(decision), goal.rootKey);
        await this.publisher.publish(session.sessionId, this.events.agentStepStarted(this.stageFor(step), {
          ...this.stepPayload(goal, step),
          actionKind: descriptor.actionKind,
          safetyLevel: descriptor.safetyLevel,
          mutatesExternalState: descriptor.mutatesExternalState,
          toolProvider: descriptor.provider,
          toolCapability: descriptor.capability,
          agentTool: descriptor.agentTool,
          mcpServer: descriptor.mcpServer,
          mcpExternalTools: descriptor.externalToolNames.join(","),
          ...this.decisionPayload(decision),
        }));
        this.logger.info("Analysis agent reasoning decision", {
          module: "core/module-ai/agent",
          operation: "agent_reasoning_decision",
          sessionId: session.sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          decisionId: decision.decisionId,
          phase: decision.phase,
          toolName: decision.toolName,
          recommendedToolName: decision.recommendedToolName,
          capability: decision.capability,
          confidence: decision.confidence,
          modelBacked: decision.modelBacked,
          title: decision.title,
          summary: decision.summary,
        });
        this.logger.info("Analysis agent step started", {
          module: "core/module-ai/agent",
          operation: "agent_step",
          sessionId: session.sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          stepId: step.stepId,
          stepOrder: step.order,
          toolName: step.toolName,
          actionKind: descriptor.actionKind,
          safetyLevel: descriptor.safetyLevel,
          mutatesExternalState: descriptor.mutatesExternalState,
          toolProvider: descriptor.provider,
          toolCapability: descriptor.capability,
          agentTool: descriptor.agentTool,
          mcpServer: descriptor.mcpServer,
          mcpExternalTools: descriptor.externalToolNames.join(","),
        });
        const stepResult = await this.executeStep({
          session,
          options,
          plan,
          goal,
          step,
          acquisition,
          artifacts,
          documentation,
          tmsPublication,
        });
        const observation = stepResult.observation;
        observations.push(observation);
        acquisition = stepResult.acquisition ?? acquisition;
        artifacts = stepResult.artifacts ?? artifacts;
        documentation = stepResult.documentation ?? documentation;
        tmsPublication = stepResult.tmsPublication ?? tmsPublication;
        if (stepResult.visualPreviews) {
          this.rememberVlmVisualPreviews(
            session.sessionId,
            plan.scopeId,
            stepResult.visualPreviews,
          );
        }

        if (observation.status === "completed") {
          await this.checkpoints.saveCompleted({
            sessionId: session.sessionId,
            scopeId: plan.scopeId,
            checkpointKey: step.toolName,
            payload: this.stepCheckpointPayload(stepResult),
            observation,
          });
        }

        const memory = this.reasoningRuntime.observe(goal.runId, observation, decision);
        await this.publisher.publish(session.sessionId, observation.status === "failed"
          ? this.events.agentStepFailed(this.stageFor(step), {
              ...this.stepPayload(goal, step),
              ...this.toolDescriptorPayload(descriptor),
              ...this.decisionPayload(decision),
              ...this.memoryPayload(memory),
              ...observation.metrics,
              stopReason: observation.stopReason ?? null,
            })
          : this.events.agentStepCompleted(this.stageFor(step), {
              ...this.stepPayload(goal, step),
              ...this.toolDescriptorPayload(descriptor),
              ...this.decisionPayload(decision),
              ...this.memoryPayload(memory),
              ...observation.metrics,
              stopReason: observation.stopReason ?? null,
            }));
        this.logger.info("Analysis agent step completed", {
          module: "core/module-ai/agent",
          operation: "agent_step",
          sessionId: session.sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          stepId: step.stepId,
          stepOrder: step.order,
          toolName: step.toolName,
          status: observation.status,
          shouldContinue: observation.shouldContinue,
          stopReason: observation.stopReason ?? null,
          metrics: observation.metrics,
        });
        if (observation.status === "failed") {
          throw new DomainValidationError(
            "ANALYSIS_AGENT_STEP_FAILED",
            "Analysis agent step failed before the goal was completed",
            {
              scopeId: plan.scopeId,
              toolName: step.toolName,
              stopReason: observation.stopReason ?? "tool_failed",
            },
          );
        }
        if (this.planner.shouldSkipRemainingSteps(observation)) {
          break;
        }
      }

      const summary = this.policy.summarizeRun({
        runId: goal.runId,
        startedAt,
        stepsPlanned: agentPlan.steps.length,
        observations,
        failed: false,
      });
      this.assertRunCompleted(summary, plan);
      await this.publisher.publish(session.sessionId, this.events.agentRunCompleted(this.runPayload(goal, summary)));
      this.logger.info("Analysis agent run completed", {
        module: "core/module-ai/agent",
        operation: "agent_run",
        sessionId: session.sessionId,
        scopeId: plan.scopeId,
        scopeIndex: plan.scopeIndex,
        rootKey: plan.root.key,
        ...summary,
      });
      if (!acquisition || !artifacts || !documentation) {
        throw new DomainValidationError(
          "ANALYSIS_AGENT_STATE_INCOMPLETE",
          "Analysis agent did not produce the required execution state",
          { scopeId: plan.scopeId },
        );
      }
      const contextSnapshot = this.createContextSnapshot(plan, acquisition);
      await this.publisher.publish(session.sessionId, this.events.analysisScopeCompleted(plan));
      return {
        plan,
        tracker: acquisition.tracker,
        boundDocumentation: acquisition.documentation.collected,
        contextSnapshot,
        requirementsReview: artifacts.requirementsReview,
        testCases: artifacts.testCases,
        documentation,
        tmsPublication,
        aiOutboundAuditTrail: artifacts.aiOutboundAuditTrail,
        generatedAt: new Date().toISOString(),
      };
    } catch (error) {
      const summary = this.policy.summarizeRun({
        runId: goal.runId,
        startedAt,
        stepsPlanned: agentPlan.steps.length,
        observations,
        failed: true,
      });
      if (await this.isCancellation(session.sessionId, error)) {
        this.logger.info("Analysis agent run cancelled", {
          module: "core/module-ai/agent",
          operation: "agent_run",
          sessionId: session.sessionId,
          scopeId: plan.scopeId,
          scopeIndex: plan.scopeIndex,
          rootKey: plan.root.key,
          errorCode: this.resolveErrorCode(error),
          ...summary,
          status: "cancelled",
          stopReason: "cancelled_by_user",
        });
        throw error;
      }
      await this.publisher.publish(session.sessionId, this.events.agentRunFailed(this.runPayload(goal, summary)));
      this.logger.error("Analysis agent run failed", {
        module: "core/module-ai/agent",
        operation: "agent_run",
        sessionId: session.sessionId,
        scopeId: plan.scopeId,
        scopeIndex: plan.scopeIndex,
        rootKey: plan.root.key,
        errorCode: this.resolveErrorCode(error),
        ...summary,
      });
      throw error;
    } finally {
      this.reasoningRuntime.finish(goal.runId);
      if (goal.browserActionsEnabled) {
        await this.agentBrowser.close(session.sessionId);
      }
    }
  }

  private restoreExecutionState(
    checkpoints: ReadonlyMap<string, AnalysisScopeCheckpointRecord>,
  ): RestoredAgentExecutionState {
    const state: {
      acquisition: AnalysisScopeAcquisitionResult | null;
      artifacts: AnalysisScopeGeneratedArtifacts | null;
      documentation: AnalysisDocumentationArtifact | null;
      tmsPublication: TmsPublicationReceipt | null;
      visualPreviews: readonly VlmVisualPreview[];
    } = {
      acquisition: null,
      artifacts: null,
      documentation: null,
      tmsPublication: null,
      visualPreviews: [],
    };

    for (const checkpoint of checkpoints.values()) {
      const payload = checkpoint.payload;
      state.acquisition = payload.acquisition ?? state.acquisition;
      state.artifacts = payload.artifacts ?? state.artifacts;
      state.documentation = payload.documentation ?? state.documentation;
      state.tmsPublication = payload.tmsPublication ?? state.tmsPublication;
      state.visualPreviews = payload.visualPreviews ?? state.visualPreviews;
    }

    return state;
  }

  private restoredObservation(
    step: AnalysisAgentPlanStep,
    checkpoint: AnalysisScopeCheckpointRecord,
  ): AnalysisAgentObservation {
    return checkpoint.observation ?? this.observation(step, "completed", {
      summary: "Шаг восстановлен из checkpoint; повторное выполнение не требуется.",
      metrics: {
        resumedFromCheckpoint: true,
        checkpointUpdatedAt: checkpoint.updatedAt,
      },
      shouldContinue: true,
    });
  }

  private stepCheckpointPayload(
    result: AgentStepExecutionResult,
  ): AnalysisScopeCheckpointPayload {
    return {
      ...(result.acquisition ? { acquisition: result.acquisition } : {}),
      ...(result.artifacts ? { artifacts: result.artifacts } : {}),
      ...(result.documentation ? { documentation: result.documentation } : {}),
      ...(result.tmsPublication !== undefined
        ? { tmsPublication: result.tmsPublication }
        : {}),
      ...(result.visualPreviews ? { visualPreviews: result.visualPreviews } : {}),
    };
  }
  protected async isCancellation(
      sessionId: string,
      error: unknown,
    ): Promise<boolean> {
      if (this.resolveErrorCode(error) === "ANALYSIS_CANCELLED_BY_USER") {
        return true;
      }
  
      const session = await this.sessions.findBySessionId(sessionId);
      return session?.status === AnalysisSessionStatus.Cancelled;
    }
}
