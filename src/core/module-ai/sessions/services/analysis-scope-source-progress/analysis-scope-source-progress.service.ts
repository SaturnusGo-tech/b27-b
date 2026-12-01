import { Injectable } from "@nestjs/common";

import type { DocumentationBindingAcquisitionProgress } from "../../../../../sub-modules/documentation/acquisition/types/documentation-binding/documentation-binding.types";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import type { TrackerTraversalProgress } from "../../../../module-tracker/acquisition/types/tracker-acquisition/tracker-acquisition.types";
import type { AnalysisScopePlan } from "../../types/analysis-scope/analysis-scope.types";

@Injectable()
export class AnalysisScopeSourceProgressService {
  public constructor(
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
  ) {}

  async publishTraversalProgress(
    sessionId: string,
    plan: AnalysisScopePlan,
    event: TrackerTraversalProgress,
  ): Promise<void> {
    if (event.type === "task_opening") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerOpening(event.key, event.relation, plan),
      );
      return;
    }

    if (event.type === "task_collected") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerCollected(event.key, event.relation, plan),
      );
      return;
    }

    if (event.type === "task_description_collected") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerDescriptionCollected(
          event.key,
          event.relation,
          event.descriptionChars,
          plan,
        ),
      );
      return;
    }

    if (event.type === "task_comments_collected") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerCommentsCollected(
          event.key,
          event.relation,
          event.commentsCount,
          event.commentTextChars,
          plan,
        ),
      );
      return;
    }

    if (event.type === "task_history_collected") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerHistoryCollected(
          event.key,
          event.relation,
          event.historySignalsCount,
          plan,
        ),
      );
      return;
    }

    if (event.type === "task_links_collected") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerLinksCollected(
          event.key,
          event.relation,
          event.linksCount,
          event.traversalLinksCount,
          plan,
        ),
      );
      return;
    }

    if (event.type === "task_link_promoted") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerLinkPromoted(
          event.key,
          event.relation,
          event.linkedKey,
          event.linkedRelation,
          event.reason,
          event.score,
          event.threshold,
          plan,
        ),
      );
      return;
    }

    if (event.type === "task_link_skipped") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerLinkSkipped(
          event.key,
          event.relation,
          event.linkedKey,
          event.linkedRelation,
          event.reason,
          event.score,
          event.threshold,
          plan,
        ),
      );
      return;
    }

    if (event.type === "task_failed") {
      await this.publisher.publish(
        sessionId,
        this.events.trackerFailed(
          event.key,
          event.relation,
          {
            code: event.code,
            message: event.message,
            retryable: event.retryable,
            category: event.category,
            httpStatus: event.httpStatus,
            ...(event.metadata ? { metadata: event.metadata } : {}),
          },
          plan,
        ),
      );
      return;
    }

    if (event.type === "limit_reached") {
      await this.publisher.publish(
        sessionId,
        this.events.limitWarning(event.limit, event.key, plan),
      );
    }
  }

  async publishDocumentationProgress(
    sessionId: string,
    plan: AnalysisScopePlan,
    event: DocumentationBindingAcquisitionProgress,
  ): Promise<void> {
    if (event.type === "documentation_reading") {
      await this.publisher.publish(
        sessionId,
        this.events.documentationReading(
          event.trackerKey,
          event.sourceId,
          event.sourceKind,
          event.documentationUrl,
          plan,
        ),
      );
      return;
    }

    if (event.type === "documentation_collected") {
      await this.publisher.publish(
        sessionId,
        this.events.documentationCollected(
          event.trackerKey,
          event.sourceId,
          event.sourceKind,
          event.contentFamily,
          event.readerToolName,
          event.textChars,
          event.truncated,
          plan,
        ),
      );
      return;
    }

    if (event.type === "documentation_link_selected") {
      await this.publisher.publish(
        sessionId,
        this.events.documentationLinkSelected(
          event.trackerKey,
          event.sourceId,
          event.sourceKind,
          event.documentationUrl,
          event.parentSourceId,
          event.origin,
          event.reason,
          event.score,
          event.threshold,
          plan,
        ),
      );
      return;
    }

    if (event.type === "documentation_link_skipped") {
      await this.publisher.publish(
        sessionId,
        this.events.documentationLinkSkipped(
          event.trackerKey,
          event.sourceKind,
          event.documentationUrl,
          event.parentSourceId,
          event.origin,
          event.reason,
          event.score,
          event.threshold,
          plan,
        ),
      );
      return;
    }

    await this.publisher.publish(
      sessionId,
      this.events.documentationFailed(
        event.trackerKey,
        event.sourceId,
        {
          code: event.code,
          message: event.message,
          retryable: event.retryable,
          category: event.category,
          httpStatus: event.httpStatus,
          metadata: {
            ...(event.metadata ?? {}),
            sourceKind: event.sourceKind,
          },
        },
        plan,
      ),
    );
  }
}
