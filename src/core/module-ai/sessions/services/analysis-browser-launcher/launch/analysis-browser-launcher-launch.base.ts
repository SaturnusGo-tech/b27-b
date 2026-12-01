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
import { AnalysisBrowserLauncherServiceRuntimeBase } from "../runtime/analysis-browser-launcher-runtime.base";

export abstract class AnalysisBrowserLauncherServiceLaunchBase extends AnalysisBrowserLauncherServiceRuntimeBase {
  async launch(): Promise<AnalysisLaunchedBrowser> {
      this.assertRobotBrowserProfile();
  
      const executablePath = this.resolveChromiumExecutablePath();
      const launchOptions = {
        executablePath,
        headless: this.config.visualTrace.chromiumHeadless,
        env: process.env,
        args: this.launchArgs(),
        // Keep the OS sandbox on. Without this Playwright injects `--no-sandbox`
        // by default, which makes Chromium show an "unsupported command-line
        // flag: --no-sandbox" infobar over the streamed page.
        chromiumSandbox: true,
      };
  
      if (this.config.visualTrace.chromiumUserDataDir) {
        this.clearStaleProfileLocks(this.config.visualTrace.chromiumUserDataDir);
        const context = await chromium.launchPersistentContext(
          this.config.visualTrace.chromiumUserDataDir,
          {
            ...launchOptions,
            viewport: this.viewport(),
            screen: this.viewport(),
            deviceScaleFactor: this.config.visualTrace.deviceScaleFactor,
            isMobile: false,
            hasTouch: false,
          },
        );
        const page = context.pages()[0] ?? (await context.newPage());
        await page.setViewportSize(this.viewport()).catch(() => undefined);
        try {
          await this.assertRobotBrowserSession(page);
        } catch (error) {
          await context.close().catch(() => undefined);
          await context.browser()?.close().catch(() => undefined);
          throw error;
        }
        return { browser: context.browser(), context, page, persistent: true };
      }
  
      const browser = await chromium.launch(launchOptions);
      const context = await browser.newContext({
        viewport: this.viewport(),
        screen: this.viewport(),
        deviceScaleFactor: this.config.visualTrace.deviceScaleFactor,
        isMobile: false,
        hasTouch: false,
        ...(this.config.visualTrace.storageStatePath
          ? { storageState: this.config.visualTrace.storageStatePath }
          : {}),
      });
      const page = await context.newPage();
      try {
        await this.assertRobotBrowserSession(page);
      } catch (error) {
        await context.close().catch(() => undefined);
        await browser.close().catch(() => undefined);
        throw error;
      }
  
      return { browser, context, page, persistent: false };
    }
}
