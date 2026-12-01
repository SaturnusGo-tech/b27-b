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
import { AnalysisScopeAgentExecutorServiceFlow15Base } from "../flow-15/analysis-scope-agent-executor-flow-15.base";

export abstract class AnalysisScopeAgentExecutorServiceFlow16Base extends AnalysisScopeAgentExecutorServiceFlow15Base {
  protected taskEvidenceSummary(
      task: BrowserWalkthroughTask,
      plan: AnalysisScopePlan,
    ): string {
      return [
        `root=${plan.root.key}`,
        `task=${task.key}`,
        task.issueType ? `type=${task.issueType}` : null,
        task.status ? `status=${task.status}` : null,
        `descriptionChars=${task.descriptionChars}`,
        `comments=${task.commentsCount}`,
        `attachments=${task.attachmentsCount}`,
        `historySignals=${task.historySignalsCount}`,
        `links=${task.linksCount}`,
      ].filter((part): part is string => Boolean(part)).join("; ");
    }
  protected documentEvidenceSummary(document: BrowserWalkthroughDocument): string {
      return [
        `source=${document.sourceId}`,
        `tracker=${document.trackerKey}`,
        `family=${document.contentFamily}`,
        `reader=${document.readerToolName}`,
        `textChars=${document.text.length}`,
      ].join("; ");
    }
  protected runPayload(
      goal: AnalysisAgentGoal,
      summary: AnalysisAgentRunSummary,
    ): Record<string, string | number | boolean | null> {
      return {
        ...this.scopePayload(goal),
        runStatus: summary.status,
        stopReason: summary.stopReason,
        stepsPlanned: summary.stepsPlanned,
        stepsExecuted: summary.stepsExecuted,
        stepsCompleted: summary.stepsCompleted,
        stepsFailed: summary.stepsFailed,
      };
    }
  protected isTrackerPublicationTool(toolName: AnalysisAgentToolName): boolean {
      return (
        toolName === "tracker_result_task_publication" ||
        toolName === "tracker_mcp_result_task_publication"
      );
    }
}
