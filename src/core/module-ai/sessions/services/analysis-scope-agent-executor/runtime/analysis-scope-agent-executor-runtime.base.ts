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
import { VlmContextEnrichmentService } from "../../../../vlm/services/vlm-context-enrichment/vlm-context-enrichment.service";
import type { VlmVisualPreview } from "../../../../vlm/services/vlm-context-enrichment/vlm-context-enrichment.service";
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
import { AnalysisScopeCheckpointsRepository } from "../../../repositories/analysis-scope-checkpoints/analysis-scope-checkpoints.repository";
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
  visualPreviews?: readonly VlmVisualPreview[];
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
export abstract class AnalysisScopeAgentExecutorServiceRuntimeBase {
  protected abstract readonly acquisition: AnalysisScopeAcquisitionService;
  protected abstract readonly topologies: AnalysisTemplateTopologyResolverService;
  protected abstract readonly artifactGeneration: AnalysisScopeArtifactGenerationService;
  protected abstract readonly documentationDrafts: AnalysisDocumentationDraftService;
  protected abstract readonly wikiPublication: AnalysisWikiPublicationService;
  protected abstract readonly vlmVisualAnalysis: VlmContextEnrichmentService;
  protected abstract readonly tmsPublication: TmsPublicationService;
  protected abstract readonly trackerAnalysisTasks: TrackerAnalysisTaskPublicationService;
  protected abstract readonly checkpoints: AnalysisScopeCheckpointsRepository;
  protected abstract readonly sessions: AnalysisSessionsRepository;
  protected abstract readonly agentBrowser: AnalysisAgentBrowserSessionService;
  protected abstract readonly planner: AnalysisAgentPlannerService;
  protected abstract readonly policy: AnalysisAgentPolicyService;
  protected abstract readonly reasoningRuntime: AnalysisAgentReasoningRuntimeService;
  protected abstract readonly tools: AnalysisAgentToolRegistryService;
  protected abstract readonly events: ProgressEventFactoryService;
  protected abstract readonly publisher: ProgressPublisherService;
  protected abstract readonly config: AppConfigService;
  protected abstract readonly logger: StructuredLoggerService;
  abstract execute( session: AnalysisSessionRecord, options: AnalysisScopeExecutionOptions, plan: AnalysisScopePlan, ): Promise<AnalysisScopeExecutionResult>;
  protected abstract isCancellation( sessionId: string, error: unknown, ): Promise<boolean>;
  protected abstract prewarmAgentBrowser( session: AnalysisSessionRecord, plan: AnalysisScopePlan, goal: AnalysisAgentGoal, ): Promise<void>;
  protected abstract resolveErrorCode(error: unknown): string;
  protected abstract executeStep(input: Readonly<{ session: AnalysisSessionRecord; options: AnalysisScopeExecutionOptions; plan: AnalysisScopePlan; goal: AnalysisAgentGoal; step: AnalysisAgentPlanStep; acquisition: AnalysisScopeAcquisitionResult | null; artifacts: AnalysisScopeGeneratedArtifacts | null; documentation: AnalysisDocumentationArtifact | null; tmsPublication: TmsPublicationReceipt | null; }>): Promise<AgentStepExecutionResult>;
  protected abstract executeBrowserWalkthrough( session: AnalysisSessionRecord, plan: AnalysisScopePlan, goal: AnalysisAgentGoal, step: AnalysisAgentPlanStep, acquisition: AnalysisScopeAcquisitionResult | null, ): Promise<AgentStepExecutionResult>;
  protected abstract rememberVlmVisualPreviews( sessionId: string, scopeId: string, previews: readonly VlmVisualPreview[], ): void;
  protected abstract walkthroughTasks( plan: AnalysisScopePlan, acquisition: AnalysisScopeAcquisitionResult | null, ): readonly BrowserWalkthroughTask[];
  protected abstract walkthroughDocuments( acquisition: AnalysisScopeAcquisitionResult | null, ): readonly BrowserWalkthroughDocument[];
  protected abstract walkSingleTask( session: AnalysisSessionRecord, plan: AnalysisScopePlan, goal: AnalysisAgentGoal, step: AnalysisAgentPlanStep, task: BrowserWalkthroughTask, ): Promise<void>;
  protected abstract walkSingleDocumentation( session: AnalysisSessionRecord, plan: AnalysisScopePlan, goal: AnalysisAgentGoal, step: AnalysisAgentPlanStep, document: BrowserWalkthroughDocument, ): Promise<void>;
  protected abstract shouldRenderDocumentPreview(document: BrowserWalkthroughDocument): boolean;
  protected abstract documentationKindLabel(contentFamily: string): string;
  protected abstract showToolSurface( sessionId: string, url: string | null, action: string, taskKey: string | null, dwellFraction?: number, ): Promise<void>;
  protected abstract trackerTaskUrl(taskKey: string): string;
  protected abstract safeWalkthroughError(error: unknown): string;
  protected abstract visualTraceBrowserErrorCode(errorMessage: string): string | null;
  protected abstract createGoal( session: AnalysisSessionRecord, options: AnalysisScopeExecutionOptions, plan: AnalysisScopePlan, ): AnalysisAgentGoal;
  protected abstract observation( step: AnalysisAgentPlanStep, status: AnalysisAgentObservation["status"], input: Readonly<{ summary: string; metrics: AnalysisAgentObservation["metrics"]; shouldContinue: boolean; stopReason?: AnalysisAgentObservation["stopReason"]; }>, ): AnalysisAgentObservation;
  protected abstract verifyReadiness( mode: AnalysisMode, context: SourceContext, requirementsReview: RequirementsReviewArtifact | null, testCases: TestCasesArtifact | null, documentation: AnalysisDocumentationArtifact | null, tmsPublication: TmsPublicationReceipt | null, ): Readonly<{ passed: boolean; summary: string; metrics: AnalysisAgentObservation["metrics"]; }>;
  protected abstract requireAcquisition( acquisition: AnalysisScopeAcquisitionResult | null, plan: AnalysisScopePlan, ): AnalysisScopeAcquisitionResult;
  protected abstract requireArtifacts( artifacts: AnalysisScopeGeneratedArtifacts | null, plan: AnalysisScopePlan, ): AnalysisScopeGeneratedArtifacts;
  protected abstract requireDocumentation( documentation: AnalysisDocumentationArtifact | null, plan: AnalysisScopePlan, ): AnalysisDocumentationArtifact;
  protected abstract assertRunCompleted( summary: AnalysisAgentRunSummary, plan: AnalysisScopePlan, ): void;
  protected abstract createContextSnapshot( plan: AnalysisScopePlan, acquisition: AnalysisScopeAcquisitionResult, ): AnalysisScopeContextSnapshot;
  protected abstract contextMetrics(context: SourceContext): AnalysisAgentObservation["metrics"];
  protected abstract artifactMetrics( artifacts: AnalysisScopeGeneratedArtifacts, ): AnalysisAgentObservation["metrics"];
  protected abstract countExternalAuditRecords( records: readonly AiOutboundAnonymizationAuditRecord[], ): number;
  protected abstract scopePayload(goal: AnalysisAgentGoal): ProgressPayload;
  protected abstract stepPayload( goal: AnalysisAgentGoal, step: AnalysisAgentPlanStep, ): ProgressPayload;
  protected abstract toolDescriptorPayload( descriptor: AnalysisAgentToolDescriptor, ): ProgressPayload;
  protected abstract decisionPayload( decision: AnalysisAgentDecision, currentFocus?: string, ): ProgressPayload;
  protected abstract memoryPayload( memory: AnalysisAgentReasoningMemory, ): ProgressPayload;
  protected abstract runtimeState( acquisition: AnalysisScopeAcquisitionResult | null, artifacts: AnalysisScopeGeneratedArtifacts | null, documentation: AnalysisDocumentationArtifact | null, ): AnalysisAgentRuntimeState;
  protected abstract decisionAction(decision: AnalysisAgentDecision): string;
  protected abstract visibleDecisionAction( decision: AnalysisAgentDecision, currentFocus?: string, ): string;
  protected abstract visibleDecisionPayload( base: ProgressPayload, decision: AnalysisAgentDecision, currentFocus?: string, extra?: ProgressPayload, ): ProgressPayload;
  protected abstract decisionActionItems( decision: AnalysisAgentDecision, currentFocus?: string, ): readonly AgentProgressActionItem[];
  protected abstract taskEvidenceSummary( task: BrowserWalkthroughTask, plan: AnalysisScopePlan, ): string;
  protected abstract documentEvidenceSummary(document: BrowserWalkthroughDocument): string;
  protected abstract runPayload( goal: AnalysisAgentGoal, summary: AnalysisAgentRunSummary, ): Record<string, string | number | boolean | null>;
  protected abstract isTrackerPublicationTool(toolName: AnalysisAgentToolName): boolean;
  protected abstract isTmsPublicationTool(toolName: AnalysisAgentToolName): boolean;
  protected abstract isWikiPublicationTool(toolName: AnalysisAgentToolName): boolean;
  protected abstract stageFor(step: AnalysisAgentPlanStep): AnalysisStage;
}
