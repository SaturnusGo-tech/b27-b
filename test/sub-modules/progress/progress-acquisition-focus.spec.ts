import { AnalysisVisualTraceTargetResolverService } from "../../../src/core/module-ai/sessions/services/analysis-visual-trace-target-resolver/analysis-visual-trace-target-resolver.service";
import type { AppConfigService } from "../../../src/shared/config/services/app-config/app-config.service";
import { ProgressDocumentationSourceEventFactoryService } from "../../../src/sub-modules/progress/events/services/progress-documentation-source-event-factory/progress-documentation-source-event-factory.service";
import { ProgressEventDraftBuilderService } from "../../../src/sub-modules/progress/events/services/progress-event-draft-builder/progress-event-draft-builder.service";
import { ProgressTrackerSourceEventFactoryService } from "../../../src/sub-modules/progress/events/services/progress-tracker-source-event-factory/progress-tracker-source-event-factory.service";
import type { ProgressEvent } from "../../../src/sub-modules/progress/events/types/progress-event/progress-event.types";

describe("Progress acquisition focus", () => {
  it("keeps fast Tracker acquisition events in the context node", () => {
    const factory = new ProgressTrackerSourceEventFactoryService(
      new ProgressEventDraftBuilderService(),
      {} as never,
    );

    const event = factory.trackerCommentsCollected("EXAMPLE-1", "child", 3, 120);

    expect(event.payload).toMatchObject({
      sourceType: "tracker",
      taskKey: "EXAMPLE-1",
      acquisitionProgressOnly: true,
      workflowFocusDisabled: true,
      visualTraceFocusDisabled: true,
      workflowNodeId: "context",
    });
  });

  it("keeps fast documentation acquisition events in the context node", () => {
    const factory = new ProgressDocumentationSourceEventFactoryService(
      new ProgressEventDraftBuilderService(),
      {} as never,
    );

    const event = factory.documentationCollected(
      "EXAMPLE-1",
      "doc:EXAMPLE-1:attachment:42",
      "tracker",
      "pdf",
      "pdf_reader",
      1024,
      false,
    );

    expect(event.payload).toMatchObject({
      sourceType: "documentation",
      taskKey: "EXAMPLE-1",
      acquisitionProgressOnly: true,
      workflowFocusDisabled: true,
      visualTraceFocusDisabled: true,
      workflowNodeId: "context",
    });
  });

  it("does not turn passive acquisition events into visual trace navigation targets", () => {
    const resolver = new AnalysisVisualTraceTargetResolverService(makeConfig());

    expect(resolver.resolve(progressEvent({
      eventType: "source_read_completed",
      message: "Комментарии задачи EXAMPLE-1 прочитаны: 3",
      payload: {
        sourceType: "tracker",
        taskKey: "EXAMPLE-1",
        visualTraceFocusDisabled: true,
        workflowNodeId: "context",
      },
    }))).toBeNull();
  });
});

function makeConfig(): AppConfigService {
  return {
    trackerApiBaseUrl: "https://workspace.example.test/api/workspace",
    visualTrace: {
      trackerWebBaseUrl: "https://tracker.example.test",
      wikiWebBaseUrl: "https://wiki.example.test",
      tmsWebBaseUrl: "https://tms.example.test",
      figmaWebBaseUrl: "https://figma.example.test",
      miroWebBaseUrl: "https://miro.example.test",
      vlmWebBaseUrl: "about:blank",
    },
  } as AppConfigService;
}

function progressEvent(patch: Partial<ProgressEvent>): ProgressEvent {
  return {
    sessionId: "00000000-0000-4000-8000-000000000001",
    sequence: 7,
    timestamp: "2026-06-19T00:00:00.000Z",
    eventType: "source_read_started",
    stage: "tracker_acquisition",
    status: "started",
    message: "event",
    payload: null,
    ...patch,
  } as ProgressEvent;
}
