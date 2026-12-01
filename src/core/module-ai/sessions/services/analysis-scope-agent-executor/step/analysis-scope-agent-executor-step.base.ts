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
import { AnalysisScopeAgentExecutorServicePrewarmBase } from "../prewarm/analysis-scope-agent-executor-prewarm.base";

export abstract class AnalysisScopeAgentExecutorServiceStepBase extends AnalysisScopeAgentExecutorServicePrewarmBase {
  private readonly vlmVisualPreviewsByScope = new Map<string, readonly VlmVisualPreview[]>();

  protected rememberVlmVisualPreviews(
    sessionId: string,
    scopeId: string,
    previews: readonly VlmVisualPreview[],
  ): void {
    const key = this.vlmVisualPreviewScopeKey(sessionId, scopeId);
    if (previews.length === 0) {
      this.vlmVisualPreviewsByScope.delete(key);
      return;
    }

    this.vlmVisualPreviewsByScope.set(key, previews);
  }

  protected visualPreviewsForTask(
    sessionId: string,
    scopeId: string,
    taskKey: string,
  ): readonly VlmVisualPreview[] {
    const normalizedTaskKey = taskKey.toUpperCase();
    return (this.vlmVisualPreviewsByScope.get(
      this.vlmVisualPreviewScopeKey(sessionId, scopeId),
    ) ?? []).filter((preview) => preview.taskKey.toUpperCase() === normalizedTaskKey);
  }

  private vlmVisualPreviewScopeKey(sessionId: string, scopeId: string): string {
    return `${sessionId}:${scopeId}`;
  }

  protected resolveErrorCode(error: unknown): string {
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        typeof error.code === "string"
      ) {
        return error.code;
      }
  
      return error instanceof DomainValidationError
        ? error.code
        : "ANALYSIS_AGENT_UNEXPECTED_FAILURE";
    }
    protected async executeStep(input: Readonly<{ session: AnalysisSessionRecord; options: AnalysisScopeExecutionOptions; plan: AnalysisScopePlan; goal: AnalysisAgentGoal; step: AnalysisAgentPlanStep; acquisition: AnalysisScopeAcquisitionResult | null; artifacts: AnalysisScopeGeneratedArtifacts | null; documentation: AnalysisDocumentationArtifact | null; tmsPublication: TmsPublicationReceipt | null; }>): Promise<AgentStepExecutionResult> { if (input.step.toolName === "analysis_scope_context_acquisition") { const acquisition = await this.acquisition.acquire(input.session.sessionId, input.plan); if (acquisition.context.evidenceSegments.length === 0) { return { acquisition, observation: this.observation(input.step, "failed", { summary: "Source context was collected but contains no evidence segments for grounded analysis.", metrics: this.contextMetrics(acquisition.context), shouldContinue: false, stopReason: "insufficient_context", }), }; } return { acquisition, observation: this.observation(input.step, "completed", { summary: "Source context collected and grounded evidence is available.", metrics: this.contextMetrics(acquisition.context), shouldContinue: true, }), }; } if (input.step.toolName === "vlm_visual_reader") { const acquisition = this.requireAcquisition(input.acquisition, input.plan); const enriched = await this.vlmVisualAnalysis.enrich({ sessionId: input.session.sessionId, plan: input.plan, context: acquisition.context, language: input.options.language, }); this.rememberVlmVisualPreviews(input.session.sessionId, input.plan.scopeId, enriched.visualPreviews); const nextAcquisition: AnalysisScopeAcquisitionResult = { ...acquisition, context: enriched.context, }; return { acquisition: nextAcquisition, visualPreviews: enriched.visualPreviews, observation: this.observation(input.step, "completed", { summary: enriched.visualEvidenceCount > 0 ? "Visual evidence was analyzed through the VLM boundary and appended to the source context." : "VLM visual reader completed without adding visual evidence.", metrics: { visualEvidenceCount: enriched.visualEvidenceCount, vlmWarningsCount: enriched.warningsCount, visualPreviewsCount: enriched.visualPreviews.length, evidenceSegments: enriched.context.evidenceSegments.length, aiContextChars: enriched.context.aiContextText.length, }, shouldContinue: true, }), }; } if (input.step.toolName === "tracker_browser_walkthrough") { return this.executeBrowserWalkthrough(input.session, input.plan, input.goal, input.step, input.acquisition); } if (this.isTrackerPublicationTool(input.step.toolName)) { if (input.plan.root.kind !== "issue") { await this.trackerAnalysisTasks.publishForPlans(input.session, [input.plan], { tmsPublication: input.tmsPublication }); return { observation: this.observation(input.step, "completed", { summary: "Tracker result task publication skipped because the scope root is a project or portfolio, not a Tracker issue.", metrics: { populateTrackerTask: input.session.request.populateTrackerTask, rootKind: input.plan.root.kind, }, shouldContinue: true, }), }; } await this.showToolSurface(input.session.sessionId, this.trackerTaskUrl(input.plan.root.key), `Tracker: проверяю публикацию результата для ${input.plan.root.key}`, input.plan.root.key); await this.trackerAnalysisTasks.publishForPlans(input.session, [input.plan], { tmsPublication: input.tmsPublication }); await this.showToolSurface(input.session.sessionId, this.trackerTaskUrl(input.plan.root.key), `Tracker: результат SOVA связан с ${input.plan.root.key}`, input.plan.root.key, 0.35); return { observation: this.observation(input.step, "completed", { summary: "Tracker result task publication boundary completed through the existing idempotent service.", metrics: { populateTrackerTask: input.session.request.populateTrackerTask, }, shouldContinue: true, }), }; } if (input.step.toolName === "analysis_artifact_generation") { const acquisition = this.requireAcquisition(input.acquisition, input.plan); const promptContext: AnalysisTemplatePromptContext = { template: input.options.template, topology: this.topologies.resolve(input.plan, acquisition.context), language: input.options.language, }; const artifacts = await this.artifactGeneration.generate(input.session.sessionId, input.options.mode, input.options.modelSelection, input.plan, acquisition.context, promptContext); return { artifacts, observation: this.observation(input.step, "completed", { summary: "Requested AI artifacts were generated through the existing model pipeline.", metrics: this.artifactMetrics(artifacts), shouldContinue: true, }), }; } if (this.isTmsPublicationTool(input.step.toolName)) { const artifacts = this.requireArtifacts(input.artifacts, input.plan); await this.showToolSurface(input.session.sessionId, this.config.visualTrace.tmsWebBaseUrl, `Готовлю экспорт тест-кейсов проекта ${this.config.tms.projectId}`, input.plan.root.key); const publication = await this.tmsPublication.publishGenerated({ sessionId: input.session.sessionId, scopeId: input.plan.scopeId, rootKey: input.plan.root.key, artifact: artifacts.testCases, }); await this.trackerAnalysisTasks.publishForPlans(input.session, [input.plan], { tmsPublication: publication }); await this.showToolSurface(input.session.sessionId, this.config.visualTrace.tmsWebBaseUrl, `Сохранено тест-кейсов ${publication.createdCount}`, input.plan.root.key, 0.45); return { tmsPublication: publication, observation: this.observation(input.step, "completed", { summary: publication.status === "created" ? "Generated test cases were published to the configured TMS sandbox project." : "TMS test case publication returned a bounded non-created status.", metrics: { tmsStatus: publication.status, tmsRequested: publication.requested, tmsProjectId: publication.projectId, tmsTestCasesPath: publication.testCasesPath, tmsWebUrl: this.config.visualTrace.tmsWebBaseUrl, tmsCreatedCount: publication.createdCount, tmsErrorCode: publication.errorCode, }, shouldContinue: true, }), }; } if (input.step.toolName === "analysis_documentation_draft_generation") { const acquisition = this.requireAcquisition(input.acquisition, input.plan); const artifacts = this.requireArtifacts(input.artifacts, input.plan); const draft = this.documentationDrafts.build({ sessionId: input.session.sessionId, language: input.options.language, plan: input.plan, context: acquisition.context, requirementsReview: artifacts.requirementsReview, testCases: artifacts.testCases, titleOverride: input.session.request.wikiDocumentation.title, }); const documentation: AnalysisDocumentationArtifact = { draft, wikiPublication: { status: "not_requested", mode: input.session.request.wikiDocumentation.mode, requested: false, pageSlug: input.session.request.wikiDocumentation.pageSlug, url: null, errorCode: null, safeMessage: null, completedAt: new Date().toISOString(), }, }; return { documentation, observation: this.observation(input.step, "completed", { summary: "Wiki-ready documentation draft was generated from grounded analysis artifacts.", metrics: { draftChars: draft.body.length, sourceReferencesCount: draft.sourceReferences.length, documentationDecisionStatus: draft.decision.status, documentationDecisionConfidence: draft.decision.confidence, shouldCreateWikiPage: draft.decision.shouldCreateWikiPage, documentationDecisionReasonCode: draft.decision.reasonCode, wikiWriteConsent: input.session.request.wikiDocumentation.writeConsent, wikiMode: input.session.request.wikiDocumentation.mode, }, shouldContinue: true, }), }; } if (this.isWikiPublicationTool(input.step.toolName)) { const documentation = this.requireDocumentation(input.documentation, input.plan); await this.showToolSurface(input.session.sessionId, this.config.visualTrace.wikiWebBaseUrl, `Wiki MCP: готовлю публикацию документации для ${input.plan.root.key}`, input.plan.root.key); const publication = await this.wikiPublication.publish({ sessionId: input.session.sessionId, scopeId: input.plan.scopeId, rootKey: input.plan.root.key, request: input.session.request.wikiDocumentation, draft: documentation.draft, }); await this.showToolSurface(input.session.sessionId, publication.url ?? this.config.visualTrace.wikiWebBaseUrl, publication.url ? "Wiki: открываю опубликованную документацию" : "Wiki: публикация завершилась без видимого URL", input.plan.root.key, 0.55); const nextDocumentation: AnalysisDocumentationArtifact = { ...documentation, wikiPublication: publication, }; return { documentation: nextDocumentation, observation: this.observation(input.step, "completed", { summary: publication.status === "created" || publication.status === "updated" ? "Wiki documentation publication completed." : "Wiki documentation publication did not mutate Wiki and returned a bounded status.", metrics: { wikiStatus: publication.status, wikiRequested: publication.requested, hasWikiUrl: publication.url !== null, wikiUrl: publication.url, errorCode: publication.errorCode, documentationDecisionStatus: documentation.draft.decision.status, shouldCreateWikiPage: documentation.draft.decision.shouldCreateWikiPage, }, shouldContinue: true, }), }; } if (input.step.toolName === "agent_readiness_verification") { const acquisition = this.requireAcquisition(input.acquisition, input.plan); const artifacts = this.requireArtifacts(input.artifacts, input.plan); const documentation = this.requireDocumentation(input.documentation, input.plan); const verification = this.verifyReadiness(input.options.mode, acquisition.context, artifacts.requirementsReview, artifacts.testCases, documentation, input.tmsPublication); return { observation: this.observation(input.step, verification.passed ? "completed" : "failed", { summary: verification.summary, metrics: verification.metrics, shouldContinue: false, stopReason: verification.passed ? "goal_completed" : "tool_failed", }), }; } throw new DomainValidationError("ANALYSIS_AGENT_TOOL_UNKNOWN", "Analysis agent attempted to execute an unknown tool", { scopeId: input.plan.scopeId, toolName: input.step.toolName, }); }
  protected async showVlmVisualPreview(sessionId: string, plan: AnalysisScopePlan, preview: VlmVisualPreview): Promise<void> { try { await this.agentBrowser.ensureSession(sessionId); await this.agentBrowser.navigateTo(sessionId, preview.url, `Открываю изображение для VLM: ${preview.name}`, preview.taskKey, { fast: true }); await this.agentBrowser.dwell(sessionId, 0.55); await this.agentBrowser.smoothScrollTo(sessionId, { y: 420, fallbackDeltaY: 420 }, `Смотрю визуальные пометки, стрелки, зачёркивания и UI-детали: ${preview.name}`); await this.agentBrowser.dwell(sessionId, 0.35); } catch (error) { this.logger.warn("VLM visual browser preview failed", { module: "core/module-ai/agent", operation: "vlm_visual_browser_preview", sessionId, scopeId: plan.scopeId, rootKey: plan.root.key, errorMessage: this.safeWalkthroughError(error), }); } }
  protected async executeBrowserWalkthrough(session: AnalysisSessionRecord, plan: AnalysisScopePlan, goal: AnalysisAgentGoal, step: AnalysisAgentPlanStep, acquisition: AnalysisScopeAcquisitionResult | null): Promise<AgentStepExecutionResult> { if (!this.config.analysisAgent.browserActionsEnabled) { return { observation: this.observation(step, "completed", { summary: "Browser walkthrough skipped: browser actions are disabled.", metrics: { browserActionsEnabled: false }, shouldContinue: true, }), }; } const tasks = this.walkthroughTasks(plan, acquisition); const documents = this.walkthroughDocuments(acquisition); try { await this.agentBrowser.ensureSession(session.sessionId); let walkedTasks = 0; let walkedDocuments = 0; const seenDocumentUrls = new Set<string>(); for (let index = 0; index < tasks.length; index += 1) { const task = tasks[index]; if (!task) continue; const nextTaskKey = tasks[index + 1]?.key ?? null; await this.walkSingleTask(session, plan, goal, step, task); walkedTasks += 1; for (const document of documents) { if (seenDocumentUrls.has(document.url)) continue; if (document.trackerKey.toUpperCase() !== task.key.toUpperCase()) continue; await this.walkSingleDocumentation(session, plan, goal, step, document); seenDocumentUrls.add(document.url); walkedDocuments += 1; } if (nextTaskKey) { const transitionDecision = await this.reasoningRuntime.decideVisibleBrowserAction({ goal, step, subjectKind: "transition", subjectKey: nextTaskKey, subjectTitle: nextTaskKey, objective: `decide why the next scoped Tracker task ${nextTaskKey} should be opened after ${task.key}`, evidenceSummary: `Previous scoped task: ${task.key}. Next scoped task: ${nextTaskKey}. Scope root: ${plan.root.key}.`, capability: "browser", }); this.agentBrowser.setAction(session.sessionId, this.visibleDecisionAction(transitionDecision)); await this.agentBrowser.dwell(session.sessionId, 0.5); } } for (const document of documents) { if (seenDocumentUrls.has(document.url)) continue; await this.walkSingleDocumentation(session, plan, goal, step, document); seenDocumentUrls.add(document.url); walkedDocuments += 1; } return { observation: this.observation(step, "completed", { summary: "Agent visually walked through the analyzed Tracker tasks and documentation in the browser.", metrics: { rootKey: plan.root.key, browserActionsEnabled: true, walkedTasks, plannedTasks: tasks.length, walkedDocuments, plannedDocuments: documents.length, }, shouldContinue: true, }), }; } catch (error) { const errorMessage = this.safeWalkthroughError(error); this.logger.warn("Analysis agent browser walkthrough failed", { module: "core/module-ai/agent", operation: "agent_browser_walkthrough", sessionId: session.sessionId, scopeId: plan.scopeId, rootKey: plan.root.key, visualTraceErrorCode: this.visualTraceBrowserErrorCode(errorMessage), errorMessage, }); return { observation: this.observation(step, "completed", { summary: "Browser walkthrough did not complete; analysis continues without the visual step.", metrics: { rootKey: plan.root.key, browserActionsEnabled: true, browserWalkthroughFailed: true, }, shouldContinue: true, }), }; } }
}
