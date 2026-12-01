import { AnalysisVisualTraceTargetResolverService } from "../../../services/analysis-visual-trace-target-resolver/analysis-visual-trace-target-resolver.service";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type { ProgressEvent } from "../../../../../../sub-modules/progress/events/types/progress-event/progress-event.types";

describe("AnalysisVisualTraceTargetResolverService", () => {
  it("resolves Tracker progress events to a safe web URL", () => {
    const resolver = new AnalysisVisualTraceTargetResolverService(makeConfig());

    expect(resolver.resolve(event({
      eventType: "source_read_started",
      message: "Открываю дочернюю задачу EXAMPLE-1",
      payload: {
        sourceType: "tracker",
        taskKey: "EXAMPLE-1",
      },
    }))).toMatchObject({
      kind: "tracker",
      url: "https://tracker.example.test/EXAMPLE-1",
      taskKey: "EXAMPLE-1",
      needsTrackerApiAuth: true,
    });
  });

  it("resolves Tracker attachment documentation events to an OAuth-only backend URL", () => {
    const resolver = new AnalysisVisualTraceTargetResolverService(makeConfig());

    expect(resolver.resolve(event({
      eventType: "source_read_started",
      message: "Агент Sova открыл PDF-документ",
      payload: {
        sourceType: "documentation",
        taskKey: "EXAMPLE-1",
        sourceId: "doc:EXAMPLE-1:attachment:42",
      },
    }))).toMatchObject({
      kind: "documentation",
      url: "https://workspace.example.test/api/workspace/attachments/42",
      sourceId: "doc:EXAMPLE-1:attachment:42",
      needsTrackerApiAuth: true,
    });
  });

  it("keeps agent progress as an action-only trace target", () => {
    const resolver = new AnalysisVisualTraceTargetResolverService(makeConfig());

    expect(resolver.resolve(event({
      eventType: "agent_step_started",
      message: "Analysis agent step started",
      payload: {
        toolName: "analysis_artifact_generation",
      },
    }))).toMatchObject({
      kind: "agent",
      url: null,
      action: "Analysis agent step started: analysis_artifact_generation",
    });
  });

  it("resolves Wiki publication agent events to the Wiki surface", () => {
    const resolver = new AnalysisVisualTraceTargetResolverService(makeConfig());

    expect(resolver.resolve(event({
      eventType: "agent_step_completed",
      message: "Analysis agent step completed",
      payload: {
        toolName: "wiki_mcp_documentation_publication",
        rootKey: "EXAMPLE-1",
        wikiUrl: "https://wiki.example.test/users/sova/example-1",
        agentDecisionTitle: "Проверяю опубликованную документацию",
      },
    }))).toMatchObject({
      kind: "wiki",
      url: "https://wiki.example.test/users/sova/example-1",
      action: "Wiki MCP: Проверяю опубликованную документацию",
      taskKey: "EXAMPLE-1",
      needsTrackerApiAuth: false,
    });
  });

  it("resolves TMS publication agent events to the configured TMS surface", () => {
    const resolver = new AnalysisVisualTraceTargetResolverService(makeConfig());

    expect(resolver.resolve(event({
      eventType: "agent_step_started",
      message: "Analysis agent step started",
      payload: {
        toolName: "tms_mcp_test_cases_publication",
        rootKey: "EXAMPLE-1",
        agentDecisionTitle: "Создаю тест-кейсы в sandbox",
      },
    }))).toMatchObject({
      kind: "tms",
      url: "https://tms.example.test",
      action: "TMS MCP: Создаю тест-кейсы в sandbox",
      taskKey: "EXAMPLE-1",
      needsTrackerApiAuth: false,
    });
  });

  it("keeps stage progress visible even when there is no URL target", () => {
    const resolver = new AnalysisVisualTraceTargetResolverService(makeConfig());

    expect(resolver.resolve(event({
      eventType: "stage_started",
      message: "Собираю контекст источников",
      payload: {},
    }))).toMatchObject({
      kind: "agent",
      url: null,
      action: "Начинаю этап: Собираю контекст источников",
    });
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

function event(
  patch: Partial<ProgressEvent>,
): ProgressEvent {
  return {
    sessionId: "00000000-0000-4000-8000-000000000001",
    sequence: 7,
    timestamp: "2026-06-06T12:00:00.000Z",
    eventType: "source_read_started",
    stage: "tracker_acquisition",
    status: "started",
    message: "event",
    payload: null,
    ...patch,
  } as ProgressEvent;
}
