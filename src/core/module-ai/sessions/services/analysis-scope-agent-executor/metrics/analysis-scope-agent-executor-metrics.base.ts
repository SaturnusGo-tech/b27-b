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
import { AnalysisScopeAgentExecutorServiceReadinessBase } from "../readiness/analysis-scope-agent-executor-readiness.base";

export abstract class AnalysisScopeAgentExecutorServiceMetricsBase extends AnalysisScopeAgentExecutorServiceReadinessBase {
  protected verifyReadiness(
      mode: AnalysisMode,
      context: SourceContext,
      requirementsReview: RequirementsReviewArtifact | null,
      testCases: TestCasesArtifact | null,
      documentation: AnalysisDocumentationArtifact | null,
      tmsPublication: TmsPublicationReceipt | null,
    ): Readonly<{
      passed: boolean;
      summary: string;
      metrics: AnalysisAgentObservation["metrics"];
    }> {
      const requiresReview = mode !== AnalysisMode.TestCasesOnly;
      const requiresTestCases = mode !== AnalysisMode.RequirementsReview;
      const hasEvidence = context.evidenceSegments.length > 0;
      const hasRequiredReview = !requiresReview || requirementsReview !== null;
      const generatedTestCasesCount = testCases?.cases.length ?? 0;
      const hasRequiredTestCases =
        !requiresTestCases || generatedTestCasesCount > 0;
      const hasDocumentationDraft =
        (documentation?.draft.body.trim().length ?? 0) > 0;
      const passed =
        hasEvidence &&
        hasRequiredReview &&
        hasRequiredTestCases &&
        hasDocumentationDraft;
  
      return {
        passed,
        summary: passed
          ? "Agent goal completed: required artifacts exist and source evidence is available."
          : "Agent goal is not complete: required context or artifacts are missing.",
        metrics: {
          evidenceSegmentsCount: context.evidenceSegments.length,
          trackerTasksCount: context.trackerTasks.length,
          documentationBindingsCount: context.documentationBindings.length,
          requiresReview,
          hasRequirementsReview: requirementsReview !== null,
          requiresTestCases,
          hasTestCases: generatedTestCasesCount > 0,
          testCasesCount: generatedTestCasesCount,
          hasDocumentationDraft,
          documentationDecisionStatus:
            documentation?.draft.decision.status ?? "not_applicable",
          shouldCreateWikiPage:
            documentation?.draft.decision.shouldCreateWikiPage ?? false,
          wikiPublicationStatus:
            documentation?.wikiPublication.status ?? "not_requested",
          tmsPublicationStatus: tmsPublication?.status ?? "not_requested",
          tmsCreatedCount: tmsPublication?.createdCount ?? 0,
          tmsProjectId: tmsPublication?.projectId ?? null,
        },
      };
    }
}
