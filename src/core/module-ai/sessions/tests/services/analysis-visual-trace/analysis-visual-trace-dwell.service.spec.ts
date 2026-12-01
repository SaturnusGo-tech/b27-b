import { AnalysisVisualTraceService } from "../../../services/analysis-visual-trace/analysis-visual-trace.service";
import { AnalysisVisualTraceTargetResolverService } from "../../../services/analysis-visual-trace-target-resolver/analysis-visual-trace-target-resolver.service";
import type { AnalysisVisualTraceRuntime } from "../../../types/analysis-visual-trace/analysis-visual-trace.types";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type { ProgressEvent } from "../../../../../../sub-modules/progress/events/types/progress-event/progress-event.types";

const MIN_DWELL_MS = 3_500;
const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const TRACKER_BASE = "https://tracker.example.test";

describe("AnalysisVisualTraceService dwell pacing", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("holds a new task navigation while inside the dwell window, then consumes it after the floor lifts", async () => {
    const harness = makeHarness({
      events: [trackerEvent("EXAMPLE-2", 11)],
    });
    // Current page is EXAMPLE-1, navigated just now (dwell armed).
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 10,
    });

    // 1s after the last nav -> still inside the 3.5s dwell -> HOLD.
    harness.now.mockReturnValue(2_000);
    await harness.poll();

    expect(harness.page.goto).not.toHaveBeenCalled();
    expect(harness.runtime().snapshot.sequence).toBe(10); // cursor NOT advanced
    expect(harness.page.screenshot).toHaveBeenCalled(); // held page re-captured

    // 4s after the last nav -> floor lifted -> consume EXAMPLE-2.
    harness.now.mockReturnValue(5_000);
    await harness.poll();

    expect(harness.page.goto).toHaveBeenCalledWith(
      `${TRACKER_BASE}/EXAMPLE-2`,
      expect.objectContaining({ waitUntil: "domcontentloaded" }),
    );
    expect(harness.runtime().snapshot.sequence).toBe(11);
  });

  it("paces tasks in order before the terminal instead of skipping the walkthrough", async () => {
    const harness = makeHarness({
      // A dense run of task navs ahead of the terminal in the SAME batch — the
      // common case when the analysis finished before the panel was opened.
      events: [
        trackerEvent("EXAMPLE-2", 11),
        trackerEvent("EXAMPLE-3", 12),
        terminalEvent("session_completed", 13),
      ],
    });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 10,
    });

    // Inside the dwell window: must HOLD on the current page, NOT jump to the
    // terminal (the old bug flipped straight to seq 13 and skipped EXAMPLE-2/3).
    harness.now.mockReturnValue(1_500);
    await harness.poll();
    expect(harness.runtime().snapshot.sequence).toBe(10);
    expect(harness.page.goto).not.toHaveBeenCalled();

    // Floor lifts: consume the NEXT task in order (EXAMPLE-2), one per pass.
    harness.now.mockReturnValue(5_000);
    await harness.poll();
    expect(harness.page.goto).toHaveBeenCalledWith(
      `${TRACKER_BASE}/EXAMPLE-2`,
      expect.objectContaining({ waitUntil: "domcontentloaded" }),
    );
    expect(harness.runtime().snapshot.sequence).toBe(11);
  });

  it("shows a terminal event immediately once reached in order (not dwell-gated)", async () => {
    const harness = makeHarness({
      events: [terminalEvent("session_completed", 13)],
    });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 4_900, // mid-dwell
      sequence: 12,
    });

    harness.now.mockReturnValue(5_000); // still inside dwell window
    await harness.poll();

    // Terminal is url:null and never dwell-gated: consumed on the same tick.
    expect(harness.runtime().snapshot.sequence).toBe(13);
    expect(harness.page.goto).not.toHaveBeenCalled();
    expect(harness.runtime().snapshot.state).toBe("stopped");
    expect(harness.runtime().snapshot.running).toBe(false);
    expect(harness.agentBrowser.close).toHaveBeenCalledWith(SESSION_ID);
  });

  it("does not tear down the stream when a screenshot times out", async () => {
    const harness = makeHarness({
      events: [trackerEvent("EXAMPLE-2", 11)],
    });
    // Capture fails exactly the way the live run did: page.screenshot timeout.
    harness.page.screenshot.mockRejectedValue(
      new Error("page.screenshot: Timeout 5000ms exceeded."),
    );
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: null, // first nav, not gated -> will navigate + capture
      sequence: 10,
    });

    harness.now.mockReturnValue(9_000);
    await harness.poll();

    // The navigation still happened; the failed screenshot was swallowed.
    expect(harness.page.goto).toHaveBeenCalled();
    // Crucially the stream is NOT killed.
    expect(harness.runtime().snapshot.errorCode).not.toBe("VISUAL_TRACE_POLL_FAILED");
    expect(harness.runtime().snapshot.state).not.toBe("error");
  });

  it("does not arm the dwell when navigation fails", async () => {
    const harness = makeHarness({
      events: [trackerEvent("EXAMPLE-2", 11)],
    });
    harness.page.goto.mockRejectedValueOnce(new Error("net::ERR_TIMED_OUT"));
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: null, // first-ever nav: not gated
      sequence: 10,
    });

    harness.now.mockReturnValue(9_000);
    await harness.poll();

    expect(harness.page.goto).toHaveBeenCalledTimes(1);
    // Failed nav must NOT stamp the dwell, so the next distinct URL is not blocked.
    expect(harness.runtime().lastNavigatedAt).toBeNull();
    expect(harness.runtime().snapshot.errorCode).toBe("VISUAL_TRACE_NAVIGATION_FAILED");
  });

  it("isDwellBlocked passes the first-ever nav, same-url and url-less targets", () => {
    const harness = makeHarness({ events: [] });
    const svc = harness.svcInternals;
    const runtime = { lastOpenedUrl: `${TRACKER_BASE}/A`, lastNavigatedAt: 1_000 };
    harness.now.mockReturnValue(1_200); // inside dwell

    // first-ever nav (lastNavigatedAt null) -> not blocked
    expect(
      svc.isDwellBlocked(
        { ...runtime, lastNavigatedAt: null } as AnalysisVisualTraceRuntime,
        target(`${TRACKER_BASE}/B`),
      ),
    ).toBe(false);
    // same url -> not blocked
    expect(
      svc.isDwellBlocked(runtime as AnalysisVisualTraceRuntime, target(`${TRACKER_BASE}/A`)),
    ).toBe(false);
    // url:null (agent event) -> not blocked
    expect(
      svc.isDwellBlocked(runtime as AnalysisVisualTraceRuntime, target(null)),
    ).toBe(false);
    // distinct url inside window -> blocked
    expect(
      svc.isDwellBlocked(runtime as AnalysisVisualTraceRuntime, target(`${TRACKER_BASE}/B`)),
    ).toBe(true);
  });

  it("enters 'finishing' when the agent browser ends (shared profile) and resumes on re-attach", async () => {
    const harness = makeHarness({ events: [], sharesProfile: true });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 10,
      mode: "attached",
    });
    harness.now.mockReturnValue(2_000);

    // Agent browser is gone (executor closed it after the walkthrough).
    harness.agentBrowser.getState.mockReturnValue(null);
    await harness.poll();

    expect(harness.runtime().snapshot.state).toBe("finishing");
    expect(harness.runtime().snapshot.running).toBe(true);
    expect(harness.runtime().mode).toBe("waiting");
    // Last real frame is kept (no error, stream not torn down).
    expect(harness.runtime().snapshot.errorCode).toBeNull();

    // A later scope reopens the agent browser -> re-attach -> back to running.
    harness.agentBrowser.getState.mockReturnValue({
      page: harness.page,
      currentAction: "Открываю задачу EXAMPLE-2",
      currentUrl: `${TRACKER_BASE}/EXAMPLE-2`,
      currentTaskKey: "EXAMPLE-2",
    });
    harness.agentBrowser.isBusy.mockReturnValue(false);
    await harness.poll();

    expect(harness.runtime().snapshot.state).toBe("running");
    expect(harness.runtime().mode).toBe("attached");
  });

  it("surfaces pipeline progress events while waiting for the agent browser", async () => {
    const harness = makeHarness({
      events: [agentEvent("Собираю контекст Epic и дочерних задач", 21)],
      sharesProfile: true,
    });
    seedRuntime(harness, {
      lastOpenedUrl: null,
      lastNavigatedAt: null,
      sequence: 20,
      mode: "waiting",
    });

    await harness.poll();

    expect(harness.runtime().snapshot.sequence).toBe(21);
    expect(harness.runtime().snapshot.currentAction).toBe(
      "Собираю контекст Epic и дочерних задач",
    );
    expect(harness.runtime().mode).toBe("waiting");
  });

  it("gives progress events priority over stale live browser action in attached mode", async () => {
    const harness = makeHarness({
      events: [agentEvent("Публикую тест-кейсы в TMS sandbox", 31)],
      sharesProfile: true,
    });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 30,
      mode: "attached",
    });
    harness.agentBrowser.getState.mockReturnValue({
      page: harness.page,
      currentAction: "Старое действие браузера",
      currentUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      currentTaskKey: "EXAMPLE-1",
      cursor: null,
      focus: null,
    });
    harness.agentBrowser.isBusy.mockReturnValue(false);

    await harness.poll();

    expect(harness.runtime().snapshot.sequence).toBe(31);
    expect(harness.runtime().snapshot.currentAction).toBe(
      "Публикую тест-кейсы в TMS sandbox",
    );
  });

  it("switches to a clean finishing surface while AI artifacts are generated", async () => {
    const harness = makeHarness({
      events: [
        agentEvent("Analysis agent step started", 41, {
          rootKey: "EXAMPLE-1",
          mode: "requirements_review_and_test_cases",
          toolName: "analysis_artifact_generation",
        }),
      ],
      sharesProfile: true,
    });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 40,
      mode: "attached",
    });
    harness.agentBrowser.getState.mockReturnValue({
      page: harness.page,
      currentAction: "Старое действие браузера",
      currentUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      currentTaskKey: "EXAMPLE-1",
      cursor: null,
      focus: null,
    });
    harness.agentBrowser.isBusy.mockReturnValue(false);

    await harness.poll();

    expect(harness.runtime().snapshot.state).toBe("finishing");
    expect(harness.runtime().snapshot.currentAction).toBe(
      "Агент SOVA генерирует артефакты анализа для EXAMPLE-1",
    );
    expect(harness.runtime().snapshot.currentUrl).toBeNull();
  });

  it("returns from the finishing surface when a real tool surface starts", async () => {
    const harness = makeHarness({
      events: [
        agentEvent("Analysis agent step started", 52, {
          rootKey: "EXAMPLE-1",
          toolName: "tms_mcp_test_cases_publication",
          tmsWebUrl: "https://tms.example.test/projects/sova/testcases",
        }),
      ],
      sharesProfile: true,
    });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 51,
      mode: "attached",
    });
    harness.runtime().snapshot = {
      ...harness.runtime().snapshot,
      state: "finishing",
      currentAction: "Агент SOVA пишет тест-кейсы для EXAMPLE-1",
    };
    harness.agentBrowser.getState.mockReturnValue({
      page: harness.page,
      currentAction: "Агент SOVA пишет тест-кейсы для EXAMPLE-1",
      currentUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      currentTaskKey: "EXAMPLE-1",
      cursor: null,
      focus: null,
    });
    harness.agentBrowser.isBusy.mockReturnValue(false);

    await harness.poll();

    expect(harness.runtime().snapshot.state).toBe("running");
    expect(harness.runtime().snapshot.currentAction).toBe(
      "TMS MCP: Analysis agent step started: tms_mcp_test_cases_publication",
    );
    expect(harness.runtime().snapshot.currentUrl).toBe(
      "https://tms.example.test/projects/sova/testcases",
    );
  });

  it("closes the trace and agent browser when a terminal event arrives while finishing", async () => {
    const harness = makeHarness({
      events: [terminalEvent("session_completed", 13)],
      sharesProfile: true,
    });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 10,
      mode: "waiting",
    });
    harness.runtime().snapshot = {
      ...harness.runtime().snapshot,
      state: "finishing",
      running: true,
    };
    harness.now.mockReturnValue(2_000);

    await harness.poll();

    expect(harness.runtime().snapshot.sequence).toBe(13);
    expect(harness.runtime().snapshot.state).toBe("stopped");
    expect(harness.runtime().snapshot.running).toBe(false);
    expect(harness.runtime().snapshot.currentAction).toBe(
      "Анализ завершён, браузер закрыт",
    );
    expect(harness.agentBrowser.close).toHaveBeenCalledWith(SESSION_ID);
  });

  it("closes the trace and agent browser when cancellation arrives while finishing", async () => {
    const harness = makeHarness({
      events: [terminalEvent("session_cancelled", 13)],
      sharesProfile: true,
    });
    seedRuntime(harness, {
      lastOpenedUrl: `${TRACKER_BASE}/EXAMPLE-1`,
      lastNavigatedAt: 1_000,
      sequence: 10,
      mode: "waiting",
    });
    harness.runtime().snapshot = {
      ...harness.runtime().snapshot,
      state: "finishing",
      running: true,
    };
    harness.now.mockReturnValue(2_000);

    await harness.poll();

    expect(harness.runtime().snapshot.sequence).toBe(13);
    expect(harness.runtime().snapshot.state).toBe("stopped");
    expect(harness.runtime().snapshot.running).toBe(false);
    expect(harness.runtime().snapshot.currentAction).toBe(
      "Анализ отменён, браузер закрыт",
    );
    expect(harness.agentBrowser.close).toHaveBeenCalledWith(SESSION_ID);
  });
});

type Harness = {
  service: AnalysisVisualTraceService;
  svcInternals: {
    poll(sessionId: string, runtime: AnalysisVisualTraceRuntime): Promise<void>;
    sessions: Map<string, AnalysisVisualTraceRuntime>;
    isDwellBlocked(runtime: AnalysisVisualTraceRuntime, target: unknown): boolean;
    createRuntime(sessionId: string): AnalysisVisualTraceRuntime;
  };
  page: ReturnType<typeof makeFakePage>;
  now: jest.SpyInstance<number, []>;
  agentBrowser: { getState: jest.Mock; isBusy: jest.Mock; close: jest.Mock };
  poll(): Promise<void>;
  runtime(): AnalysisVisualTraceRuntime;
};

function makeHarness(input: {
  events: ProgressEvent[];
  sharesProfile?: boolean;
}): Harness {
  const config = makeConfig(input.sharesProfile ?? false);
  const eventsRepo = {
    listAfterLimit: jest.fn().mockResolvedValue(input.events),
  };
  const resolver = new AnalysisVisualTraceTargetResolverService(config);
  const launcher = { launch: jest.fn(), classifyStartError: jest.fn() };
  const agentBrowser = {
    getState: jest.fn().mockReturnValue(null),
    isBusy: jest.fn(),
    close: jest.fn().mockResolvedValue(undefined),
  };
  const logger = { warn: jest.fn(), info: jest.fn(), error: jest.fn() };

  const service = new AnalysisVisualTraceService(
    config,
    eventsRepo as never,
    resolver,
    launcher as never,
    agentBrowser as never,
    logger as never,
  );

  const svcInternals = service as unknown as Harness["svcInternals"];
  const page = makeFakePage();
  const now = jest.spyOn(Date, "now");

  return {
    service,
    svcInternals,
    page,
    now,
    agentBrowser,
    poll: () => svcInternals.poll(SESSION_ID, svcInternals.sessions.get(SESSION_ID)!),
    runtime: () => svcInternals.sessions.get(SESSION_ID)!,
  };
}

function seedRuntime(
  harness: Harness,
  patch: Readonly<{
    lastOpenedUrl: string | null;
    lastNavigatedAt: number | null;
    sequence: number;
    mode?: AnalysisVisualTraceRuntime["mode"];
  }>,
): void {
  const runtime = harness.svcInternals.createRuntime(SESSION_ID);
  runtime.mode = patch.mode ?? "replay";
  runtime.page = harness.page as never;
  runtime.lastOpenedUrl = patch.lastOpenedUrl;
  runtime.lastNavigatedAt = patch.lastNavigatedAt;
  runtime.snapshot = { ...runtime.snapshot, running: true, sequence: patch.sequence };
  harness.svcInternals.sessions.set(SESSION_ID, runtime);
}

function makeFakePage() {
  return {
    isClosed: jest.fn().mockReturnValue(false),
    setExtraHTTPHeaders: jest.fn().mockResolvedValue(undefined),
    goto: jest.fn().mockResolvedValue(undefined),
    waitForLoadState: jest.fn().mockResolvedValue(undefined),
    waitForTimeout: jest.fn().mockResolvedValue(undefined),
    title: jest.fn().mockResolvedValue("Task"),
    evaluate: jest.fn().mockResolvedValue(undefined),
    screenshot: jest.fn().mockResolvedValue(Buffer.from("png")),
    setContent: jest.fn().mockResolvedValue(undefined),
  };
}

function makeConfig(sharesProfile = false): AppConfigService {
  return {
    trackerOauthToken: "token",
    trackerApiBaseUrl: "https://workspace.example.test/api/workspace",
    analysisAgent: {
      browserActionsEnabled: sharesProfile,
    },
    visualTrace: {
      enabled: true,
      replayBatchSize: 200,
      navigationTimeoutMs: 12_000,
      screenshotTimeoutMs: 5_000,
      pollIntervalMs: 1_200,
      replayFrameMs: 900,
      liveFrameMs: 250,
      liveAgentOverlayEnabled: true,
      minPageDwellMs: MIN_DWELL_MS,
      renderSettleMs: 1_200,
      waitForNetworkIdle: true,
      keepRealPageOnAgentEvents: true,
      authHeadersEnabled: false,
      trackerWebBaseUrl: TRACKER_BASE,
      chromiumUserDataDir: sharesProfile ? "/tmp/sova-profile" : null,
    },
  } as unknown as AppConfigService;
}

function trackerEvent(taskKey: string, sequence: number): ProgressEvent {
  return event({
    sequence,
    eventType: "source_read_started",
    message: `Открываю задачу ${taskKey}`,
    payload: { sourceType: "tracker", taskKey },
  });
}

function terminalEvent(
  eventType: "session_completed" | "session_failed" | "session_cancelled",
  sequence: number,
): ProgressEvent {
  return event({
    sequence,
    eventType,
    status:
      eventType === "session_failed"
        ? "failed"
        : eventType === "session_cancelled"
          ? "cancelled"
          : "completed",
    message: "Анализ завершён",
    payload: {},
  });
}

function agentEvent(
  message: string,
  sequence: number,
  payload: NonNullable<ProgressEvent["payload"]> = { rootKey: "EXAMPLE-1" },
): ProgressEvent {
  return event({
    sequence,
    eventType: "agent_step_started",
    status: "started",
    message,
    payload,
  });
}

function target(url: string | null) {
  return { kind: "tracker", url, action: "x", taskKey: null, sourceId: null, sequence: 0, needsTrackerApiAuth: false };
}

function event(patch: Partial<ProgressEvent>): ProgressEvent {
  return {
    sessionId: SESSION_ID,
    sequence: 1,
    timestamp: "2026-06-06T12:00:00.000Z",
    eventType: "source_read_started",
    stage: "tracker_acquisition",
    status: "started",
    message: "event",
    payload: null,
    ...patch,
  } as ProgressEvent;
}
