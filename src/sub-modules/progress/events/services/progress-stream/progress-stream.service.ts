import { Injectable } from "@nestjs/common";
import type { MessageEvent } from "@nestjs/common";
import { Observable } from "rxjs";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import type { ProgressEvent } from "../../types/progress-event/progress-event.types";
import { ProgressEventsRepository } from "../../repositories/progress-events/progress-events.repository";

@Injectable()
export class ProgressStreamService {
  public constructor(
    private readonly repository: ProgressEventsRepository,
    private readonly config: AppConfigService,
    private readonly metrics: AppMetricsService,
  ) {}

  async stream(
    sessionId: string,
    afterSequence: number,
  ): Promise<Observable<MessageEvent>> {
    const backlog = await this.repository.listAfter(sessionId, afterSequence);
    this.metrics.observedSseReconnect(backlog.length);

    return new Observable<MessageEvent>((subscriber) => {
      let cursor = afterSequence;
      let active = true;
      let polling = false;

      const emit = (event: ProgressEvent): void => {
        if (!active || event.sequence <= cursor) return;
        cursor = event.sequence;
        subscriber.next(this.toMessageEvent(event));
        if (this.isTerminal(event)) {
          active = false;
          subscriber.complete();
        }
      };

      for (const event of backlog) {
        emit(event);
        if (!active) return undefined;
      }

      const poll = async (): Promise<void> => {
        if (!active || polling) return;
        polling = true;
        try {
          const events = await this.repository.listAfter(sessionId, cursor);
          for (const event of events) {
            emit(event);
            if (!active) break;
          }
        } catch (error) {
          active = false;
          subscriber.error(error);
        } finally {
          polling = false;
        }
      };

      const timer = setInterval(
        () => void poll(),
        this.config.progressStream.pollIntervalMs,
      );
      void poll();

      return () => {
        active = false;
        clearInterval(timer);
      };
    });
  }

  private toMessageEvent(event: ProgressEvent): MessageEvent {
    return {
      id: String(event.sequence),
      type: event.eventType,
      data: event,
    };
  }

  private isTerminal(event: ProgressEvent): boolean {
    return (
      event.eventType === "session_completed" ||
      event.eventType === "session_failed" ||
      event.eventType === "session_cancelled"
    );
  }
}
