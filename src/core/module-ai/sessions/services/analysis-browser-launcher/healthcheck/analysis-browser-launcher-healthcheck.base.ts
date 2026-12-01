import { Injectable } from "@nestjs/common";
import { existsSync, lstatSync, readFileSync, readlinkSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import type { Page } from "playwright";

import { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";

export type AnalysisLaunchedBrowser = Readonly<{
  browser: import("playwright").Browser | null;
  context: import("playwright").BrowserContext;
  page: import("playwright").Page;
  persistent: boolean;
}>;
import { AnalysisBrowserLauncherServiceProfileBase } from "../profile/analysis-browser-launcher-profile.base";

export abstract class AnalysisBrowserLauncherServiceHealthcheckBase extends AnalysisBrowserLauncherServiceProfileBase {
  protected assertRobotBrowserProfile(): void {
      const {
        allowLegacyBrowserProfile,
        browserActor,
        legacyChromiumUserDataDir,
        requireRobotBrowserProfile,
        robotBrowserProfileMarkerRequired,
        robotBrowserUserDataDir,
        storageStatePath,
        chromiumUserDataDir,
      } = this.config.visualTrace;
  
      if (!requireRobotBrowserProfile) return;
  
      if (
        legacyChromiumUserDataDir &&
        !robotBrowserUserDataDir &&
        !allowLegacyBrowserProfile
      ) {
        throw new Error(
          "VISUAL_TRACE_PERSONAL_BROWSER_PROFILE_BLOCKED: VISUAL_TRACE_CHROMIUM_USER_DATA_DIR is a legacy browser profile variable. Use VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR for the Sova robot profile, or explicitly set VISUAL_TRACE_ALLOW_LEGACY_BROWSER_PROFILE=true for local debugging.",
        );
      }
  
      if (!chromiumUserDataDir && !storageStatePath) {
        throw new Error(
          "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_REQUIRED: visual trace must run as the Sova robot. Set VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR to a dedicated robot profile, or set VISUAL_TRACE_STORAGE_STATE_PATH to a robot storage-state file.",
        );
      }
  
      if (!chromiumUserDataDir) return;
  
      if (
        !allowLegacyBrowserProfile &&
        this.isKnownPersonalChromiumProfile(chromiumUserDataDir)
      ) {
        throw new Error(
          "VISUAL_TRACE_PERSONAL_BROWSER_PROFILE_BLOCKED: refusing to launch visual trace with a personal Chromium profile. Create a dedicated robot profile and set VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR.",
        );
      }
  
      if (!robotBrowserProfileMarkerRequired) return;
  
      const markerPath = this.robotBrowserProfileMarkerPath(chromiumUserDataDir);
      let actor: string;
      try {
        actor = readFileSync(markerPath, "utf8").trim();
      } catch {
        throw new Error(
          `VISUAL_TRACE_ROBOT_BROWSER_PROFILE_NOT_PREPARED: missing robot profile marker ${markerPath}. Create the marker with "${browserActor}" after preparing the dedicated robot profile.`,
        );
      }
  
      if (actor !== browserActor) {
        throw new Error(
          `VISUAL_TRACE_ROBOT_BROWSER_PROFILE_NOT_PREPARED: robot profile marker ${markerPath} contains "${actor || "<empty>"}", expected "${browserActor}".`,
        );
      }
    }
  protected robotBrowserProfileMarkerPath(userDataDir: string): string {
      return join(userDataDir, ".sova-browser-actor");
    }
  protected isKnownPersonalChromiumProfile(userDataDir: string): boolean {
      const normalized = this.normalizePath(userDataDir);
      return this.knownPersonalChromiumProfileRoots().some((candidate) =>
        this.isSameOrChildPath(normalized, this.normalizePath(candidate)),
      );
    }
  protected knownPersonalChromiumProfileRoots(): readonly string[] {
      const home = homedir();
      return [
        join(home, "Library/Application Support/Chromium"),
        join(home, "Library/Application Support/Google/Chrome"),
        join(home, ".config/chromium"),
        join(home, ".config/google-chrome"),
        ...(process.env.LOCALAPPDATA ? [join(process.env.LOCALAPPDATA, "Google/Chrome/User Data"), join(process.env.LOCALAPPDATA, "Chromium/User Data")] : []),
      ];
    }
}
