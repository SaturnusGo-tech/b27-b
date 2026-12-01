import { ProgressPublisherService } from "../../../src/sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { AnalysisStage } from "../../../src/core/module-ai/sessions/types/analysis-stage/analysis-stage";
import type {
  ProgressEvent,
  ProgressEventDraft,
} from "../../../src/sub-modules/progress/events/types/progress-event/progress-event.types";

const SESSION_ID = "00000000-0000-4000-8000-000000000002";

describe("ProgressPublisherService", () => {
  it("auto-finalizes active stages before a completed terminal event", async () => {
    const repository = makeRepository([
      event(1, {
        eventType: "stage_started",
        stage: AnalysisStage.TrackerAcquisition,
        status: "started",
      }),
    ]);
    const publisher = new ProgressPublisherService(repository as never);

    await publisher.publish(SESSION_ID, {
      eventType: "session_completed",
      stage: AnalysisStage.Finished,
      status: "completed",
      message: "done",
    });

    expect(repository.events).toEqual([
      expect.objectContaining({
        eventType: "stage_started",
        stage: AnalysisStage.TrackerAcquisition,
        status: "started",
      }),
      expect.objectContaining({
        eventType: "stage_completed",
        stage: AnalysisStage.TrackerAcquisition,
        status: "completed",
        payload: expect.objectContaining({ autoFinalized: true }),
      }),
      expect.objectContaining({
        eventType: "session_completed",
        stage: AnalysisStage.Finished,
        status: "completed",
      }),
    ]);
  });

  it("auto-finalizes active stages as cancelled before a cancellation terminal event", async () => {
    const repository = makeRepository([
      event(1, {
        eventType: "stage_started",
        stage: AnalysisStage.ContextAssembly,
        status: "started",
      }),
    ]);
    const publisher = new ProgressPublisherService(repository as never);

    await publisher.publish(SESSION_ID, {
      eventType: "session_cancelled",
      stage: AnalysisStage.Finished,
      status: "cancelled",
      message: "cancelled",
    });

    expect(repository.events[1]).toEqual(
      expect.objectContaining({
        eventType: "stage_completed",
        stage: AnalysisStage.ContextAssembly,
        status: "cancelled",
      }),
    );
    expect(repository.events[2]).toEqual(
      expect.objectContaining({
        eventType: "session_cancelled",
        stage: AnalysisStage.Finished,
        status: "cancelled",
      }),
    );
  });

  it("auto-finalizes a previous active stage before starting the next pipeline stage", async () => {
    const repository = makeRepository([
      event(1, {
        eventType: "stage_started",
        stage: AnalysisStage.TrackerAcquisition,
        status: "started",
      }),
    ]);
    const publisher = new ProgressPublisherService(repository as never);

    await publisher.publish(SESSION_ID, {
      eventType: "stage_started",
      stage: AnalysisStage.ContextAssembly,
      status: "started",
      message: "context",
    });

    expect(repository.events[1]).toEqual(
      expect.objectContaining({
        eventType: "stage_completed",
        stage: AnalysisStage.TrackerAcquisition,
        status: "completed",
      }),
    );
    expect(repository.events[2]).toEqual(
      expect.objectContaining({
        eventType: "stage_started",
        stage: AnalysisStage.ContextAssembly,
        status: "started",
      }),
    );
  });
});

function makeRepository(seed: readonly ProgressEvent[]) {
  const events = [...seed];
  const repository = {
    events,
    listAfter: jest.fn(async (_sessionId: string, afterSequence: number) =>
      events.filter((item) => item.sequence > afterSequence),
    ),
    append: jest.fn(async (sessionId: string, draft: ProgressEventDraft) => {
      const next = {
        sessionId,
        sequence: events.length + 1,
        timestamp: "2026-06-08T00:00:00.000Z",
        eventType: draft.eventType,
        stage: draft.stage,
        status: draft.status,
        message: draft.message,
        payload: draft.payload ?? null,
      } satisfies ProgressEvent;
      events.push(next);
      return next;
    }),
  };

  return repository;
}

function event(
  sequence: number,
  patch: Partial<ProgressEvent>,
): ProgressEvent {
  return {
    sessionId: SESSION_ID,
    sequence,
    timestamp: "2026-06-08T00:00:00.000Z",
    eventType: "stage_started",
    stage: AnalysisStage.SessionCreated,
    status: "started",
    message: "event",
    payload: null,
    ...patch,
  } as ProgressEvent;
}
