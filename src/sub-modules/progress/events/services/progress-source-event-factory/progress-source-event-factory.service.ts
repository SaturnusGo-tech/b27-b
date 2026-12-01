import { Injectable } from "@nestjs/common";

import type { AnalysisScopePlan } from "../../../../../core/module-ai/sessions/types/analysis-scope/analysis-scope.types";
import type {
  ProgressEventDraft,
  ProgressFailureContext,
} from "../../types/progress-event/progress-event.types";
import { ProgressDocumentationSourceEventFactoryService } from "../progress-documentation-source-event-factory/progress-documentation-source-event-factory.service";
import { ProgressTrackerSourceEventFactoryService } from "../progress-tracker-source-event-factory/progress-tracker-source-event-factory.service";

@Injectable()
export class ProgressSourceEventFactoryService {
  public constructor(
    private readonly tracker: ProgressTrackerSourceEventFactoryService,
    private readonly documentation: ProgressDocumentationSourceEventFactoryService,
  ) {}

  trackerOpening(taskKey: string, relation: string, scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.tracker.trackerOpening(taskKey, relation, scope);
  }

  trackerCollected(taskKey: string, relation: string, scope?: AnalysisScopePlan): ProgressEventDraft {
    return this.tracker.trackerCollected(taskKey, relation, scope);
  }

  trackerDescriptionCollected(
    taskKey: string,
    relation: string,
    descriptionChars: number,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.tracker.trackerDescriptionCollected(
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
    return this.tracker.trackerCommentsCollected(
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
    return this.tracker.trackerHistoryCollected(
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
    return this.tracker.trackerLinksCollected(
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
    return this.tracker.trackerLinkPromoted(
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
    return this.tracker.trackerLinkSkipped(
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
    return this.tracker.trackerFailed(taskKey, relation, failure, scope);
  }

  documentationReading(
    taskKey: string,
    sourceId: string,
    sourceKind: string,
    documentationUrl: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.documentation.documentationReading(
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
    return this.documentation.documentationCollected(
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
    return this.documentation.documentationLinkSelected(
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
    return this.documentation.documentationLinkSkipped(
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
    return this.documentation.documentationFailed(taskKey, sourceId, failure, scope);
  }

  limitWarning(
    limit: "depth" | "tasks" | "relations",
    key?: string,
    scope?: AnalysisScopePlan,
  ): ProgressEventDraft {
    return this.tracker.limitWarning(limit, key, scope);
  }
}
