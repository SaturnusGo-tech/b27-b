import { Injectable } from "@nestjs/common";

import type { AnalysisScopePlan } from "../../../../../core/module-ai/sessions/types/analysis-scope/analysis-scope.types";
import { AnalysisStage } from "../../../../../core/module-ai/sessions/types/analysis-stage/analysis-stage";
import type {
  ProgressEventDraft,
  ProgressFailureContext,
  ProgressPayload,
} from "../../types/progress-event/progress-event.types";
import { ProgressEventDraftBuilderService } from "../progress-event-draft-builder/progress-event-draft-builder.service";
import { ProgressExecutionDiagnosticEventFactoryService } from "../progress-execution-diagnostic-event-factory/progress-execution-diagnostic-event-factory.service";
import { ProgressScopeEventFactoryService } from "../progress-scope-event-factory/progress-scope-event-factory.service";
import { ProgressSessionEventFactoryService } from "../progress-session-event-factory/progress-session-event-factory.service";
import { ProgressSourceEventFactoryService } from "../progress-source-event-factory/progress-source-event-factory.service";

@Injectable()
export class ProgressEventFactoryService {
  public constructor(
    private readonly drafts: ProgressEventDraftBuilderService,
    private readonly sessionEvents: ProgressSessionEventFactoryService,
    private readonly executionEvents: ProgressExecutionDiagnosticEventFactoryService,
    private readonly scopeEvents: ProgressScopeEventFactoryService,
    private readonly sourceEvents: ProgressSourceEventFactoryService,
  ) {}

  sessionCreated(): ProgressEventDraft { return this.sessionEvents.sessionCreated(); }
  requestValidationStarted(): ProgressEventDraft { return this.sessionEvents.requestValidationStarted(); }
  requestValidationCompleted(): ProgressEventDraft { return this.sessionEvents.requestValidationCompleted(); }
  referencesNormalizationStarted(): ProgressEventDraft { return this.sessionEvents.referencesNormalizationStarted(); }
  referencesNormalizationCompleted(): ProgressEventDraft { return this.sessionEvents.referencesNormalizationCompleted(); }
  outputValidationStarted(): ProgressEventDraft { return this.sessionEvents.outputValidationStarted(); }
  outputValidationCompleted(): ProgressEventDraft { return this.sessionEvents.outputValidationCompleted(); }
  resultPersistenceStarted(): ProgressEventDraft { return this.sessionEvents.resultPersistenceStarted(); }
  resultPersistenceCompleted(): ProgressEventDraft { return this.sessionEvents.resultPersistenceCompleted(); }
  recoveryScheduled(
    attempt: number,
    maxAttempts: number,
    failure: ProgressFailureContext,
  ): ProgressEventDraft {
    return this.executionEvents.recoveryScheduled(attempt, maxAttempts, failure);
  }
  sessionCompleted(warningsCount: number): ProgressEventDraft {
    return this.sessionEvents.sessionCompleted(warningsCount);
  }
  sessionCancelled(reason: string): ProgressEventDraft {
    return this.sessionEvents.sessionCancelled(reason);
  }
  resultPublicationWarning(
    code: string,
    message: string,
    sourceId?: string,
  ): ProgressEventDraft {
    return this.sessionEvents.resultPublicationWarning(code, message, sourceId);
  }
  sessionFailed(
    failure: ProgressFailureContext,
    attempts: number,
    maxAttempts: number,
  ): ProgressEventDraft {
    return this.executionEvents.sessionFailed(failure, attempts, maxAttempts);
  }
  analysisScopePlanned(scope: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.analysisScopePlanned(scope); }
  analysisScopeStarted(scope: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.analysisScopeStarted(scope); }
  analysisScopeCompleted(scope: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.analysisScopeCompleted(scope); }
  agentRunStarted(payload?: ProgressPayload): ProgressEventDraft {
    return this.drafts.event(
      "agent_run_started",
      AnalysisStage.ContextAssembly,
      "started",
      "Analysis agent run started",
      payload,
    );
  }
  agentStepStarted(
    stage: ProgressEventDraft["stage"],
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    return this.drafts.event(
      "agent_step_started",
      stage,
      "started",
      "Analysis agent step started",
      payload,
    );
  }
  agentStepCompleted(
    stage: ProgressEventDraft["stage"],
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    return this.drafts.event(
      "agent_step_completed",
      stage,
      "completed",
      "Analysis agent step completed",
      payload,
    );
  }
  agentStepFailed(
    stage: ProgressEventDraft["stage"],
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    return this.drafts.event(
      "agent_step_failed",
      stage,
      "failed",
      "Analysis agent step failed",
      payload,
    );
  }
  agentRunCompleted(payload?: ProgressPayload): ProgressEventDraft {
    return this.drafts.event(
      "agent_run_completed",
      AnalysisStage.Finished,
      "completed",
      "Analysis agent run completed",
      payload,
    );
  }
  agentRunFailed(payload?: ProgressPayload): ProgressEventDraft {
    return this.drafts.event(
      "agent_run_failed",
      AnalysisStage.Finished,
      "failed",
      "Analysis agent run failed",
      payload,
    );
  }
  trackerAcquisitionStarted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.trackerAcquisitionStarted(scope); }
  trackerAcquisitionCompleted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.trackerAcquisitionCompleted(scope); }
  documentationAcquisitionStarted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.documentationAcquisitionStarted(scope); }
  documentationAcquisitionCompleted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.documentationAcquisitionCompleted(scope); }
  contextAssemblyStarted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.contextAssemblyStarted(scope); }
  contextAssemblyCompleted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.contextAssemblyCompleted(scope); }
  requirementsReviewStarted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.requirementsReviewStarted(scope); }
  requirementsReviewCompleted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.requirementsReviewCompleted(scope); }
  testCasesGenerationStarted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.testCasesGenerationStarted(scope); }
  testCasesGenerationCompleted(scope?: AnalysisScopePlan): ProgressEventDraft { return this.scopeEvents.testCasesGenerationCompleted(scope); }

  providerReadinessWaiting(
    delayMs: number,
    failure: ProgressFailureContext,
  ): ProgressEventDraft {
    return this.executionEvents.providerReadinessWaiting(delayMs, failure);
  }

  retryScheduled(
    attempt: number,
    maxAttempts: number,
    delayMs: number,
    failure: ProgressFailureContext,
  ): ProgressEventDraft {
    return this.executionEvents.retryScheduled(
      attempt,
      maxAttempts,
      delayMs,
      failure,
    );
  }

  trackerOpening(
    taskKey: string,
    relation: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerOpening(taskKey, relation, scope);
  }

  trackerCollected(
    taskKey: string,
    relation: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerCollected(taskKey, relation, scope);
  }

  trackerDescriptionCollected(
    taskKey: string,
    relation: string,
    descriptionChars: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerDescriptionCollected(
      taskKey,
      relation,
      descriptionChars,
      scope,
    );
  }

  trackerCommentsCollected(
    taskKey: string,
    relation: string,
    commentsCount: number,
    commentTextChars: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerCommentsCollected(
      taskKey,
      relation,
      commentsCount,
      commentTextChars,
      scope,
    );
  }

  trackerHistoryCollected(
    taskKey: string,
    relation: string,
    historySignalsCount: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerHistoryCollected(
      taskKey,
      relation,
      historySignalsCount,
      scope,
    );
  }

  trackerLinksCollected(
    taskKey: string,
    relation: string,
    linksCount: number,
    traversalLinksCount: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerLinksCollected(
      taskKey,
      relation,
      linksCount,
      traversalLinksCount,
      scope,
    );
  }

  trackerLinkPromoted(
    taskKey: string,
    relation: string,
    linkedKey: string,
    linkedRelation: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerLinkPromoted(
      taskKey,
      relation,
      linkedKey,
      linkedRelation,
      reason,
      score,
      threshold,
      scope,
    );
  }

  trackerLinkSkipped(
    taskKey: string,
    relation: string,
    linkedKey: string,
    linkedRelation: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerLinkSkipped(
      taskKey,
      relation,
      linkedKey,
      linkedRelation,
      reason,
      score,
      threshold,
      scope,
    );
  }

  trackerFailed(
    taskKey: string,
    relation: string,
    failure: ProgressFailureContext,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.trackerFailed(
      taskKey,
      relation,
      failure,
      scope,
    );
  }

  documentationReading(
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    documentationUrl: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.documentationReading(
      taskKey,
      sourceId,
      sourceKind,
      documentationUrl,
      scope,
    );
  }

  documentationCollected(
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    contentFamily: string,
    readerToolName: string,
    textChars: number,
    truncated: boolean,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.documentationCollected(
      taskKey,
      sourceId,
      sourceKind,
      contentFamily,
      readerToolName,
      textChars,
      truncated,
      scope,
    );
  }

  documentationLinkSelected(
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    documentationUrl: string,
    parentSourceId: string,
    origin: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.documentationLinkSelected(
      taskKey,
      sourceId,
      sourceKind,
      documentationUrl,
      parentSourceId,
      origin,
      reason,
      score,
      threshold,
      scope,
    );
  }

  documentationLinkSkipped(
    taskKey: string,
    sourceKind: string,
    documentationUrl: string,
    parentSourceId: string,
    origin: string,
    reason: string,
    score: number,
    threshold: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.documentationLinkSkipped(
      taskKey,
      sourceKind,
      documentationUrl,
      parentSourceId,
      origin,
      reason,
      score,
      threshold,
      scope,
    );
  }

  documentationFailed(
    taskKey: string,
    sourceId: string,
    failure: ProgressFailureContext,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.documentationFailed(
      taskKey,
      sourceId,
      failure,
      scope,
    );
  }

  limitWarning(
    limit: "depth" | "tasks" | "relations",
    key?: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.sourceEvents.limitWarning(limit, key, scope);
  }

  stageStarted(
    stage: ProgressEventDraft["stage"],
    message: string,
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    return this.drafts.stageStarted(stage, message, payload);
  }

  stageCompleted(
    stage: ProgressEventDraft["stage"],
    message: string,
    payload?: ProgressPayload,
  ): ProgressEventDraft {
    return this.drafts.stageCompleted(stage, message, payload);
  }
}
