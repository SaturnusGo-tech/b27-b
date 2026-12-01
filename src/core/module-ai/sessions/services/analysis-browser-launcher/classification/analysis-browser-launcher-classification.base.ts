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
import { AnalysisBrowserLauncherServiceLaunchBase } from "../launch/analysis-browser-launcher-launch.base";

export abstract class AnalysisBrowserLauncherServiceClassificationBase extends AnalysisBrowserLauncherServiceLaunchBase {
  /**
     * Chromium guards a profile dir with a `SingletonLock` symlink whose target is
     * `host-pid`. A crashed/killed previous launch leaves a STALE lock that blocks
     * the next persistent launch ("profile appears to be in use"). Remove the lock
     * (and its Cookie/Socket siblings) ONLY when no live process owns it, so we
     * never steal a profile from a genuinely running browser.
     */
    protected clearStaleProfileLocks(userDataDir: string): void {
      const lockPath = join(userDataDir, "SingletonLock");
      let target: string;
      try {
        if (!lstatSync(lockPath).isSymbolicLink()) return;
        target = readlinkSync(lockPath);
      } catch {
        return; // no lock, or not readable — let Playwright handle it
      }
  
      const pid = Number(target.split("-").pop());
      if (Number.isInteger(pid) && pid > 0 && this.isProcessAlive(pid)) {
        return; // a live process owns the profile — do NOT touch it
      }
  
      for (const name of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
        rmSync(join(userDataDir, name), { force: true });
      }
    }
  protected isProcessAlive(pid: number): boolean {
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        // EPERM => process exists but not ours; ESRCH => no such process.
        return (error as NodeJS.ErrnoException).code === "EPERM";
      }
    }
  viewport(): Readonly<{ width: number; height: number }> {
      return {
        width: this.config.visualTrace.viewportWidth,
        height: this.config.visualTrace.viewportHeight,
      };
    }
}
