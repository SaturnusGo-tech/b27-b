import { ProgressStreamService } from "../../../src/sub-modules/progress/events/services/progress-stream/progress-stream.service";
import { AnalysisStage } from "../../../src/core/module-ai/sessions/types/analysis-stage/analysis-stage";
import type { AppConfigService } from "../../../src/shared/config/services/app-config/app-config.service";
import type { ProgressEvent } from "../../../src/sub-modules/progress/events/types/progress-event/progress-event.types";

const SESSION_ID = "00000000-0000-4000-8000-000000000003";

describe("ProgressStreamService", () => {
  it("completes SSE stream when backlog contains a cancellation terminal event", async () => {
    const repository = {
      listAfter: jest.fn().mockResolvedValue([
        event({
          eventType: "session_cancelled",
          stage: AnalysisStage.Finished,
          status: "cancelled",
          message: "cancelled",
        }),
      ]),
    };
    const metrics = { observedSseReconnect: jest.fn() };
    const service = new ProgressStreamService(
      repository as never,
      { progressStream: { pollIntervalMs: 1_000 } } as AppConfigService,
      metrics as never,
    );

    const stream = await service.stream(SESSION_ID, 0);
    const messages: unknown[] = [];

    await new Promise<void>((resolve, reject) => {
      stream.subscribe({
        next: (message) => messages.push(message),
        error: reject,
        complete: resolve,
      });
    });

    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual(
      expect.objectContaining({
        type: "session_cancelled",
      }),
    );
  });
});

function event(patch: Partial<ProgressEvent>): ProgressEvent {
  return {
    sessionId: SESSION_ID,
    sequence: 1,
    timestamp: "2026-06-08T00:00:00.000Z",
    eventType: "session_cancelled",
    stage: AnalysisStage.Finished,
    status: "cancelled",
    message: "event",
    payload: null,
    ...patch,
  } as ProgressEvent;
}
