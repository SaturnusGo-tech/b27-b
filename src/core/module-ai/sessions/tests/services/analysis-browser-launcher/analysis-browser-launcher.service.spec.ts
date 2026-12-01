import { AnalysisBrowserLauncherService } from "../../../services/analysis-browser-launcher/analysis-browser-launcher.service";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";

describe("AnalysisBrowserLauncherService.classifyStartError", () => {
  it("classifies a locked Chromium profile as VISUAL_TRACE_PROFILE_LOCKED", () => {
    const launcher = new AnalysisBrowserLauncherService(makeConfig());

    expect(
      launcher.classifyStartError(
        "Failed to create a ProcessSingleton for your profile directory. SingletonLock present.",
      ),
    ).toBe("VISUAL_TRACE_PROFILE_LOCKED");
    expect(
      launcher.classifyStartError("The profile appears to be in use by another process"),
    ).toBe("VISUAL_TRACE_PROFILE_LOCKED");
  });

  it("still classifies a missing executable and storage state", () => {
    const launcher = new AnalysisBrowserLauncherService(makeConfig("/tmp/state.json"));

    expect(
      launcher.classifyStartError("Chromium executable was not found"),
    ).toBe("VISUAL_TRACE_CHROMIUM_NOT_FOUND");
    expect(
      launcher.classifyStartError("ENOENT: no such file or directory, open '/tmp/state.json'"),
    ).toBe("VISUAL_TRACE_STORAGE_STATE_NOT_FOUND");
  });

  it("classifies robot browser profile policy errors", () => {
    const launcher = new AnalysisBrowserLauncherService(makeConfig());

    expect(
      launcher.classifyStartError(
        "VISUAL_TRACE_PERSONAL_BROWSER_PROFILE_BLOCKED: refusing personal profile",
      ),
    ).toBe("VISUAL_TRACE_PERSONAL_BROWSER_PROFILE_BLOCKED");
    expect(
      launcher.classifyStartError(
        "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_NOT_PREPARED: missing marker",
      ),
    ).toBe("VISUAL_TRACE_ROBOT_BROWSER_PROFILE_NOT_PREPARED");
    expect(
      launcher.classifyStartError(
        "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_REQUIRED: set robot profile",
      ),
    ).toBe("VISUAL_TRACE_ROBOT_BROWSER_PROFILE_REQUIRED");
    expect(
      launcher.classifyStartError(
        "VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED: redirected to passport",
      ),
    ).toBe("VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED");
    expect(
      launcher.classifyStartError(
        "VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_FAILED: could not open Tracker",
      ),
    ).toBe("VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_FAILED");
  });

  it("falls back to VISUAL_TRACE_START_FAILED for unknown errors", () => {
    const launcher = new AnalysisBrowserLauncherService(makeConfig());

    expect(launcher.classifyStartError("something unexpected went wrong")).toBe(
      "VISUAL_TRACE_START_FAILED",
    );
  });
});

function makeConfig(storageStatePath: string | null = null): AppConfigService {
  return {
    visualTrace: {
      storageStatePath,
    },
  } as AppConfigService;
}
