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
import { AnalysisBrowserLauncherServiceExecutableBase } from "../executable/analysis-browser-launcher-executable.base";

export abstract class AnalysisBrowserLauncherServiceProfileBase extends AnalysisBrowserLauncherServiceExecutableBase {
  protected resolveChromiumExecutablePath(): string {
      const configured = this.config.visualTrace.chromiumExecutablePath;
      if (configured) {
        if (existsSync(configured)) return configured;
  
        throw new Error(
          "Chromium executable from VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH was not found",
        );
      }
  
      const detected = this.chromiumExecutableCandidates().find((candidate) =>
        existsSync(candidate),
      );
      if (detected) return detected;
  
      throw new Error(
        "Chromium executable was not found. Configure VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH",
      );
    }
  protected chromiumExecutableCandidates(): readonly string[] {
    return [chromium.executablePath()];
  }
}
