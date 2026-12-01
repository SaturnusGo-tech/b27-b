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
export abstract class AnalysisBrowserLauncherServiceRuntimeBase {
  protected abstract readonly config: AppConfigService;
  abstract launch(): Promise<AnalysisLaunchedBrowser>;
  protected abstract clearStaleProfileLocks(userDataDir: string): void;
  protected abstract isProcessAlive(pid: number): boolean;
  abstract viewport(): Readonly<{ width: number; height: number }>;
  abstract classifyStartError(errorMessage: string): string;
  protected abstract launchArgs(): string[];
  protected abstract resolveChromiumExecutablePath(): string;
  protected abstract chromiumExecutableCandidates(): readonly string[];
  protected abstract assertRobotBrowserProfile(): void;
  protected abstract robotBrowserProfileMarkerPath(userDataDir: string): string;
  protected abstract isKnownPersonalChromiumProfile(userDataDir: string): boolean;
  protected abstract knownPersonalChromiumProfileRoots(): readonly string[];
  protected abstract normalizePath(value: string): string;
  protected abstract isSameOrChildPath(value: string, parent: string): boolean;
  protected abstract assertRobotBrowserSession(page: Page): Promise<void>;
  protected abstract isRobotLoginUrl(url: string): boolean;
  protected abstract hasLoginForm(page: Page): Promise<boolean>;
  protected abstract safeBrowserError(error: unknown): string;
}
