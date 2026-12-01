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

type AgentStepExecutionResult = Readonly<{
  observation: AnalysisAgentObservation;
  acquisition?: AnalysisScopeAcquisitionResult;
  artifacts?: AnalysisScopeGeneratedArtifacts;
  documentation?: AnalysisDocumentationArtifact;
  tmsPublication?: TmsPublicationReceipt | null;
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
import { AnalysisScopeAgentExecutorServiceRunBase } from "../run/analysis-scope-agent-executor-run.base";

export abstract class AnalysisScopeAgentExecutorServicePrewarmBase extends AnalysisScopeAgentExecutorServiceRunBase {
  protected async prewarmAgentBrowser(
      session: AnalysisSessionRecord,
      plan: AnalysisScopePlan,
      goal: AnalysisAgentGoal,
    ): Promise<void> {
      if (!goal.browserActionsEnabled) return;
  
      const action =
        goal.language === "en"
          ? `SOVA opens ${goal.rootKey} and prepares the analysis scope`
          : `SOVA открывает ${goal.rootKey} и готовит scope анализа`;
      const payload = {
        ...this.scopePayload(goal),
        sourceType: "tracker",
        taskKey: goal.rootKey,
        toolName: "tracker_browser_walkthrough",
        agentRuntimeVersion: "v2",
        agentDecisionPhase: "observe",
        agentDecisionTitle: action,
        agentDecisionSummary:
          goal.language === "en"
            ? "The browser starts before heavy context acquisition so the visual trace is alive immediately."
            : "Браузер стартует до тяжёлого сбора контекста, чтобы visual trace сразу был живым.",
        agentDecisionCapability: "browser",
        agentDecisionModelBacked: false,
        actionItems: [
          {
            title: action,
            detail:
              goal.language === "en"
                ? "Preparing the first visible frame before the heavy context acquisition starts."
                : "Готовлю первый видимый кадр до тяжёлого сбора контекста.",
            status: "running",
            kind: "browser",
          },
        ],
      } as const;
  
      try {
        await this.publisher.publish(session.sessionId, {
          eventType: "source_read_started",
          stage: AnalysisStage.ContextAssembly,
          status: "started",
          message: action,
          payload,
        });
        await this.agentBrowser.ensureSession(session.sessionId);
        await this.agentBrowser.navigateTo(
          session.sessionId,
          this.trackerTaskUrl(goal.rootKey),
          action,
          goal.rootKey,
          { fast: true },
        );
        // A short dwell makes the first frame observable without delaying the
        // real analysis for a full page dwell.
        await this.agentBrowser.dwell(session.sessionId, 0.2);
        await this.publisher.publish(session.sessionId, {
          eventType: "source_read_completed",
          stage: AnalysisStage.ContextAssembly,
          status: "completed",
          message: action,
          payload,
        });
      } catch (error) {
        const errorMessage = this.safeWalkthroughError(error);
        const visualTraceErrorCode =
          this.visualTraceBrowserErrorCode(errorMessage);
        this.logger.warn("Analysis agent browser prewarm failed", {
          module: "core/module-ai/agent",
          operation: "agent_browser_prewarm",
          sessionId: session.sessionId,
          scopeId: plan.scopeId,
          rootKey: goal.rootKey,
          code: "AGENT_BROWSER_PREWARM_FAILED",
          visualTraceErrorCode,
          errorMessage,
        });
        if (
          this.config.visualTrace.robotBrowserSessionExpiredIsFatal &&
          visualTraceErrorCode === "VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED"
        ) {
          throw error;
        }
      }
    }
}
