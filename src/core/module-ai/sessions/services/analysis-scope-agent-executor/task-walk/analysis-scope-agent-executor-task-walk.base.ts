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
import { AnalysisScopeAgentExecutorServiceBrowserWalkthroughBase } from "../browser-walkthrough/analysis-scope-agent-executor-browser-walkthrough.base";

export abstract class AnalysisScopeAgentExecutorServiceTaskWalkBase extends AnalysisScopeAgentExecutorServiceBrowserWalkthroughBase {
  protected walkthroughDocuments(
      acquisition: AnalysisScopeAcquisitionResult | null,
    ): readonly BrowserWalkthroughDocument[] {
      const ordered = new Map<string, BrowserWalkthroughDocument>();
  
      for (const item of acquisition?.documentation.collected ?? []) {
        const url =
          item.documentation.finalUrl.trim() ||
          item.documentation.requestedUrl.trim();
        if (!url || ordered.has(url)) continue;
  
        ordered.set(url, {
          sourceId: item.documentation.sourceId,
          trackerKey: item.trackerKey.toUpperCase(),
          sourceKind: item.sourceKind,
          url,
          contentFamily: item.documentation.contentFamily,
          readerToolName: item.documentation.readerToolName,
          text: item.documentation.text,
        });
      }
  
      const documents = [...ordered.values()];
      const limit = this.config.analysisAgent.browserWalkthroughMaxDocuments;
      if (documents.length <= limit) return documents;

      const taskOrder = [
        ...new Set(
          (acquisition?.tracker.tasks ?? [])
            .map((task) => task.key?.toUpperCase())
            .filter((key): key is string => Boolean(key)),
        ),
      ];
      const byTask = new Map<string, BrowserWalkthroughDocument[]>();
      for (const document of documents) {
        const taskKey = document.trackerKey.toUpperCase();
        byTask.set(taskKey, [...(byTask.get(taskKey) ?? []), document]);
      }

      const fair: BrowserWalkthroughDocument[] = [];
      let index = 0;
      while (fair.length < limit) {
        let added = false;
        for (const taskKey of taskOrder) {
          const document = byTask.get(taskKey)?.[index];
          if (!document) continue;
          fair.push(document);
          added = true;
          if (fair.length >= limit) break;
        }
        if (!added) break;
        index += 1;
      }

      for (const document of documents) {
        if (fair.length >= limit) break;
        if (!fair.includes(document)) fair.push(document);
      }

      return fair;
    }
  protected async walkSingleTask(session: AnalysisSessionRecord, plan: AnalysisScopePlan, goal: AnalysisAgentGoal, step: AnalysisAgentPlanStep, task: BrowserWalkthroughTask): Promise<void> { const sessionId = session.sessionId; const base = this.config.visualTrace.trackerWebBaseUrl.replace(/\/+$/, ""); const taskUrl = `${base}/${encodeURIComponent(task.key)}`; const label = task.title ? `${task.key} — ${task.title}` : task.key; const trackerPayload = { agentRunId: `agent:${sessionId}:${plan.scopeId}`, scopeId: plan.scopeId, scopeIndex: plan.scopeIndex, scopesTotal: plan.scopesTotal, rootKey: plan.root.key, trackerKey: plan.root.key, trackerReference: plan.root.input, trackerTitle: task.key.toUpperCase() === plan.root.key.toUpperCase() ? task.title : null, documentationCount: plan.documentationBindings.length, mode: session.request.mode, sourceType: "tracker", taskKey: task.key, toolName: "tracker_browser_walkthrough", } as const; const decision = await this.reasoningRuntime.decideVisibleBrowserAction({ goal, step, subjectKind: "tracker_task", subjectKey: task.key, subjectTitle: task.title ?? task.key, objective: task.key.toUpperCase() === plan.root.key.toUpperCase() ? "establish the root Epic/task context before comparing child tasks" : "check whether this scoped task changes, narrows or contradicts the root requirement", evidenceSummary: this.taskEvidenceSummary(task, plan), capability: "browser", }); const decisionAction = this.visibleDecisionAction(decision); await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: decisionAction, payload: this.visibleDecisionPayload(trackerPayload, decision), }); await this.agentBrowser.navigateTo(sessionId, taskUrl, decisionAction, task.key); await this.agentBrowser.dwell(sessionId); await this.agentBrowser.smoothScrollTo(sessionId, { y: 600, fallbackDeltaY: 700 }, this.visibleDecisionAction(decision, "Сверяю описание с root scope")); await this.agentBrowser.dwell(sessionId, 0.5); await this.agentBrowser.smoothScrollTo(sessionId, { y: 1300, fallbackDeltaY: 700 }, this.visibleDecisionAction(decision, "Ищу уточнения, ограничения и риск расхождений")); await this.agentBrowser.dwell(sessionId, 0.5); await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: this.visibleDecisionAction(decision, "Проверяю комментарии как источник актуальных договорённостей"), payload: this.visibleDecisionPayload(trackerPayload, decision, "Проверяю комментарии как источник актуальных договорённостей"), }); await this.agentBrowser.openCommentsTab(sessionId, this.visibleDecisionAction(decision, "Открываю комментарии, чтобы поймать изменения требований")); await this.agentBrowser.dwell(sessionId, 0.5); const maxComments = Math.min(this.config.analysisAgent.browserWalkthroughMaxCommentsPerTask, task.commentsCount); for (let i = 0; i < maxComments; i += 1) { await this.agentBrowser.readComment(sessionId, i, this.visibleDecisionAction(decision, `Читаю комментарий #${i + 1}: ищу уточнение, отмену логики или спорное решение`)); await this.agentBrowser.dwell(sessionId, 0.5); } if (task.attachmentsCount > 0) { await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: this.visibleDecisionAction(decision, `Открываю вкладку «Вложения»: проверяю ${task.attachmentsCount} файлов как возможный источник требований`), payload: this.visibleDecisionPayload(trackerPayload, decision, `Открываю вкладку «Вложения»: проверяю ${task.attachmentsCount} файлов как возможный источник требований`), }); await this.agentBrowser.openAttachmentsTab(sessionId, this.visibleDecisionAction(decision, "Открываю вложения, чтобы не пропустить документы, макеты или таблицы")); await this.agentBrowser.dwell(sessionId, 0.55); await this.agentBrowser.smoothScrollTo(sessionId, { y: 520, fallbackDeltaY: 520 }, this.visibleDecisionAction(decision, "Просматриваю список вложений перед чтением документов отдельными tools")); await this.agentBrowser.dwell(sessionId, 0.35); } const visualPreviews = this.visualPreviewsForTask(sessionId, plan.scopeId, task.key); if (visualPreviews.length > 0) { await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: this.visibleDecisionAction(decision, `Открываю визуальные материалы задачи: найдено ${visualPreviews.length}`), payload: this.visibleDecisionPayload(trackerPayload, decision, `Открываю визуальные материалы задачи: найдено ${visualPreviews.length}`, { visualEvidenceCount: visualPreviews.length }), }); for (const preview of visualPreviews) { await this.showVlmVisualPreview(sessionId, plan, preview); } await this.agentBrowser.navigateTo(sessionId, taskUrl, this.visibleDecisionAction(decision, `Возвращаюсь к ${task.key}: связываю visual evidence с задачей`), task.key, { fast: true }); await this.agentBrowser.dwell(sessionId, 0.3); } await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: this.visibleDecisionAction(decision, task.historySignalsCount > 0 ? `Открываю вкладку «История»: найдено важных изменений ${task.historySignalsCount}` : "Открываю вкладку «История»: проверяю, не менялись ли рискованные поля"), payload: this.visibleDecisionPayload(trackerPayload, decision, task.historySignalsCount > 0 ? `Открываю вкладку «История»: найдено важных изменений ${task.historySignalsCount}` : "Открываю вкладку «История»: проверяю, не менялись ли рискованные поля", { historySignalsCount: task.historySignalsCount }), }); await this.agentBrowser.openHistoryTab(sessionId, this.visibleDecisionAction(decision, "Открываю историю задачи: ищу изменения статуса, описания, сроков, приоритета и ответственности")); await this.agentBrowser.dwell(sessionId, 0.45); const maxHistoryItems = Math.min(this.config.analysisAgent.browserWalkthroughMaxHistoryItemsPerTask, task.historySignalsCount); for (let i = 0; i < maxHistoryItems; i += 1) { await this.agentBrowser.readHistoryItem(sessionId, i, this.visibleDecisionAction(decision, `Проверяю событие истории #${i + 1}: беру в анализ только бизнес-опасные изменения`)); await this.agentBrowser.dwell(sessionId, 0.35); } await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: this.visibleDecisionAction(decision, `Завершил видимую проверку ${label}`), payload: this.visibleDecisionPayload(trackerPayload, decision, `Завершил видимую проверку ${label}`), }); }
  protected async walkSingleDocumentation(session: AnalysisSessionRecord, plan: AnalysisScopePlan, goal: AnalysisAgentGoal, step: AnalysisAgentPlanStep, document: BrowserWalkthroughDocument): Promise<void> { const sessionId = session.sessionId; const kind = this.documentationKindLabel(document.contentFamily); const label = `${kind} · ${document.sourceId}`; const payload = { agentRunId: `agent:${sessionId}:${plan.scopeId}`, scopeId: plan.scopeId, scopeIndex: plan.scopeIndex, rootKey: plan.root.key, mode: session.request.mode, sourceType: "documentation", sourceId: document.sourceId, sourceKind: document.sourceKind, documentationUrl: document.url, trackerKey: document.trackerKey, contentFamily: document.contentFamily, readerToolName: document.readerToolName, toolName: `${document.readerToolName}_browser_walkthrough`, } as const; const decision = await this.reasoningRuntime.decideVisibleBrowserAction({ goal, step, subjectKind: "document", subjectKey: document.sourceId, subjectTitle: label, objective: "extract document evidence and compare it with Tracker description, comments and planned test coverage", evidenceSummary: this.documentEvidenceSummary(document), capability: "document", }); const decisionAction = this.visibleDecisionAction(decision); await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: decisionAction, payload: this.visibleDecisionPayload(payload, decision), }); const nativePreviewUrl = this.nativeDocumentPreviewUrl(document); const shouldPreviewFirst = this.shouldRenderDocumentPreview(document); const openedDocument = nativePreviewUrl ? await this.agentBrowser.navigateTo(sessionId, nativePreviewUrl, this.visibleDecisionAction(decision, `Открываю ${kind} в реальном viewer`), document.trackerKey) : shouldPreviewFirst ? false : await this.agentBrowser.navigateTo(sessionId, document.url, decisionAction, document.trackerKey); if (!openedDocument) { await this.agentBrowser.renderDocumentPreview(sessionId, { title: `${kind}: ${document.sourceId}`, sourceId: document.sourceId, url: document.url, contentFamily: document.contentFamily, readerToolName: document.readerToolName, text: document.text, }, this.visibleDecisionAction(decision, `Открываю ${kind} через SOVA Document Reader`), document.trackerKey); } await this.agentBrowser.dwell(sessionId, nativePreviewUrl ? 0.95 : 0.75); await this.agentBrowser.smoothScrollTo(sessionId, { y: 520, fallbackDeltaY: 520 }, this.visibleDecisionAction(decision, nativePreviewUrl ? `Просматриваю ${kind}: ищу изображения, схемы и важные визуальные блоки` : `Активирован ${document.readerToolName}: извлекаю правила и сценарии`)); await this.agentBrowser.dwell(sessionId, 0.45); await this.agentBrowser.smoothScrollTo(sessionId, { y: 1080, fallbackDeltaY: 560 }, this.visibleDecisionAction(decision, "Сверяю документ с задачами, комментариями и будущими тест-кейсами")); await this.agentBrowser.dwell(sessionId, 0.45); await this.publisher.publish(sessionId, { eventType: "source_read_completed", stage: AnalysisStage.ContextAssembly, status: "completed", message: this.visibleDecisionAction(decision, `Документ ${label} добавлен в evidence`), payload: this.visibleDecisionPayload(payload, decision, `Документ ${label} добавлен в evidence`), }); const base = this.config.visualTrace.trackerWebBaseUrl.replace(/\/+$/, ""); const taskUrl = `${base}/${encodeURIComponent(document.trackerKey)}`; await this.agentBrowser.navigateTo(sessionId, taskUrl, this.visibleDecisionAction(decision, `Возвращаюсь к ${document.trackerKey}, чтобы сопоставить документ с задачей`), document.trackerKey); await this.agentBrowser.dwell(sessionId, 0.35); }
  protected shouldRenderDocumentPreview(document: BrowserWalkthroughDocument): boolean {
      if (document.contentFamily === "word") return true;
      if (document.contentFamily === "spreadsheet") return true;
      if (document.contentFamily === "text") return true;
      if (/\/v3\/attachments\//i.test(document.url) && !this.nativeDocumentPreviewUrl(document)) return true;
      return false;
    }
  protected nativeDocumentPreviewUrl(document: BrowserWalkthroughDocument): string | null {
      if (document.contentFamily !== "pdf") return null;
      const preview = new URL(
        "/api/analysis/documentation-sources/reader",
        `http://127.0.0.1:${this.config.port}`,
      );
      preview.searchParams.set("url", document.url);
      preview.searchParams.set("name", `${document.sourceId}.pdf`);
      return preview.toString();
    }
}
