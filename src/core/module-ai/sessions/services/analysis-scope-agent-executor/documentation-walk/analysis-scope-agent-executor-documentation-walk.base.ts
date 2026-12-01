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
import { AnalysisScopeAgentExecutorServiceTaskWalkBase } from "../task-walk/analysis-scope-agent-executor-task-walk.base";

export abstract class AnalysisScopeAgentExecutorServiceDocumentationWalkBase extends AnalysisScopeAgentExecutorServiceTaskWalkBase {
  protected documentationKindLabel(contentFamily: string): string {
      if (contentFamily === "pdf") return "PDF-документ";
      if (contentFamily === "word") return "Word-документ";
      if (contentFamily === "spreadsheet") return "Excel-документ";
      if (contentFamily === "html") return "HTML-документ";
      if (contentFamily === "markdown") return "Markdown-документ";
      return "документ";
    }
  protected async showToolSurface(
      sessionId: string,
      url: string | null,
      action: string,
      taskKey: string | null,
      dwellFraction = 0.5,
    ): Promise<void> {
      await this.publishToolSurfaceEvent(sessionId, url, action, taskKey);
      this.agentBrowser.setAction(sessionId, action, taskKey);
      if (url && url !== "about:blank") {
        await this.agentBrowser.navigateTo(sessionId, url, action, taskKey);
      }
      await this.agentBrowser.dwell(sessionId, dwellFraction);
    }
  protected async publishToolSurfaceEvent(
      sessionId: string,
      url: string | null,
      action: string,
      taskKey: string | null,
    ): Promise<void> {
      const toolName = this.resolveToolSurfaceName(url, action);
      if (!toolName) return;

      const payload: Record<string, ProgressPayload[keyof ProgressPayload]> = {
        toolName,
        taskKey: taskKey ?? null,
        rootKey: taskKey ?? null,
        stageLabel: this.resolveToolSurfaceStageLabel(toolName),
        eventLabel: this.resolveToolSurfaceEventLabel(toolName, action),
      };

      if (toolName.startsWith("tms_")) {
        payload.tmsWebUrl = url ?? this.config.visualTrace.tmsWebBaseUrl;
      }
      if (toolName.startsWith("wiki_")) {
        payload.wikiUrl = url ?? this.config.visualTrace.wikiWebBaseUrl;
        payload.documentationUrl = url ?? this.config.visualTrace.wikiWebBaseUrl;
      }
      if (toolName.startsWith("tracker_") && url) {
        payload.trackerUrl = url;
      }

      await this.publisher.publish(sessionId, {
        eventType: "agent_step_started",
        stage: AnalysisStage.Persistence,
        status: "started",
        message: action,
        payload,
      });
    }
  protected resolveToolSurfaceName(
      url: string | null,
      action: string,
    ): string | null {
      const normalizedAction = action.toLowerCase();
      const normalizedUrl = (url ?? "").toLowerCase();

      if (
        normalizedAction.startsWith("tms") ||
        normalizedUrl.includes("/tms/") ||
        normalizedUrl.includes("testcases")
      ) {
        return "tms_mcp_test_cases_publication";
      }

      if (
        normalizedAction.startsWith("wiki") ||
        normalizedUrl.includes("/workspace/documents/")
      ) {
        return "wiki_mcp_documentation_publication";
      }

      if (
        normalizedAction.startsWith("tracker") ||
        normalizedUrl.includes("/workspace/issues/")
      ) {
        return "tracker_result_task_publication";
      }

      return null;
    }
  protected resolveToolSurfaceStageLabel(toolName: string): string {
      if (toolName.startsWith("tms_")) return "Публикация в TMS";
      if (toolName.startsWith("wiki_")) return "Публикация в Wiki";
      if (toolName.startsWith("tracker_")) return "Публикация в Tracker";
      return "Публикация результата";
    }
  protected resolveToolSurfaceEventLabel(toolName: string, action: string): string {
      if (toolName.startsWith("tms_")) return "Открыт TMS sandbox";
      if (toolName.startsWith("wiki_")) return "Открыта Wiki-документация";
      if (toolName.startsWith("tracker_")) return "Открыта связанная задача";
      return action;
    }
  protected trackerTaskUrl(taskKey: string): string {
      const base = this.config.visualTrace.trackerWebBaseUrl.replace(/\/+$/, "");
      return `${base}/${encodeURIComponent(taskKey.toUpperCase())}`;
    }
  protected safeWalkthroughError(error: unknown): string {
      if (!(error instanceof Error) || !error.message.trim()) {
        return "Browser walkthrough failed";
      }
      return error.message.replace(/\s+/g, " ").slice(0, 300);
    }
}
