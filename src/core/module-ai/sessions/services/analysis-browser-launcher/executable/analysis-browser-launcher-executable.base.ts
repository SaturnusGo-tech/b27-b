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
import { AnalysisBrowserLauncherServiceClassificationBase } from "../classification/analysis-browser-launcher-classification.base";

export abstract class AnalysisBrowserLauncherServiceExecutableBase extends AnalysisBrowserLauncherServiceClassificationBase {
  /**
     * Classifies a Playwright launch/navigation error message into a stable,
     * user-safe code. Shared so both contours surface identical diagnostics.
     */
    classifyStartError(errorMessage: string): string {
      const normalized = errorMessage.toLowerCase();
  
      if (normalized.includes("visual_trace_personal_browser_profile_blocked")) {
        return "VISUAL_TRACE_PERSONAL_BROWSER_PROFILE_BLOCKED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_profile_not_prepared")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_NOT_PREPARED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_profile_required")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_REQUIRED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_session_expired")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED";
      }
  
      if (normalized.includes("visual_trace_robot_browser_healthcheck_failed")) {
        return "VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_FAILED";
      }
  
      if (
        normalized.includes("chromium executable") ||
        normalized.includes("executable doesn't exist")
      ) {
        return "VISUAL_TRACE_CHROMIUM_NOT_FOUND";
      }
  
      if (
        normalized.includes("singletonlock") ||
        (normalized.includes("profile") &&
          (normalized.includes("in use") ||
            normalized.includes("cannot create") ||
            normalized.includes("already in use")))
      ) {
        return "VISUAL_TRACE_PROFILE_LOCKED";
      }
  
      if (
        normalized.includes("host system is missing dependencies") ||
        normalized.includes("missing dependencies")
      ) {
        return "VISUAL_TRACE_BROWSER_DEPENDENCIES_MISSING";
      }
  
      if (
        this.config.visualTrace.storageStatePath &&
        (normalized.includes("storage state") ||
          normalized.includes("enoent") ||
          normalized.includes("no such file"))
      ) {
        return "VISUAL_TRACE_STORAGE_STATE_NOT_FOUND";
      }
  
      return "VISUAL_TRACE_START_FAILED";
    }
  protected launchArgs(): string[] {
      const args = [
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-features=Translate",
      ];
  
      if (this.config.visualTrace.chromiumUserDataDir) {
        // Chromium keeps the logged-in session under the "Default" profile dir.
        args.push("--profile-directory=Default");
  
        // New headless renders a real logged-in profile far more reliably than
        // legacy headless. Headed launches need no extra flag.
        if (this.config.visualTrace.chromiumHeadless) {
          args.push("--headless=new");
        }
      }
  
      return args;
    }
}
