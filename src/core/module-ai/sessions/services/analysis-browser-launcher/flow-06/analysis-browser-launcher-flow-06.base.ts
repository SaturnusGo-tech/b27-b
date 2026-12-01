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
import { AnalysisBrowserLauncherServiceHealthcheckBase } from "../healthcheck/analysis-browser-launcher-healthcheck.base";

export abstract class AnalysisBrowserLauncherServiceFlow06Base extends AnalysisBrowserLauncherServiceHealthcheckBase {
  protected normalizePath(value: string): string {
      return resolve(value).replace(/\/+$/, "");
    }
  protected isSameOrChildPath(value: string, parent: string): boolean {
      return value === parent || value.startsWith(`${parent}/`);
    }
  protected async assertRobotBrowserSession(page: Page): Promise<void> {
      if (!this.config.visualTrace.robotBrowserHealthcheckEnabled) return;
  
      const url = this.config.visualTrace.robotBrowserHealthcheckUrl;
      try {
        await page.goto(url, {
          waitUntil: "domcontentloaded",
          timeout: this.config.visualTrace.navigationTimeoutMs,
        });
        await page
          .waitForTimeout(Math.min(this.config.visualTrace.renderSettleMs, 700))
          .catch(() => undefined);
      } catch (error) {
        throw new Error(
          `VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_FAILED: could not open ${url}. ${this.safeBrowserError(error)}`,
        );
      }
  
      if (this.isRobotLoginUrl(page.url())) {
        throw new Error(
          `VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED: robot browser profile was redirected to login URL ${page.url()}. Refresh the robot browser profile outside the user visual trace.`,
        );
      }
  
      if (await this.hasLoginForm(page)) {
        throw new Error(
          "VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED: robot browser profile opened a login form. Refresh the robot browser profile outside the user visual trace.",
        );
      }
    }
  protected isRobotLoginUrl(url: string): boolean {
      const normalized = url.toLowerCase();
      return this.config.visualTrace.robotBrowserLoginUrlPatterns.some((pattern) =>
        normalized.includes(pattern.toLowerCase()),
      );
    }
  protected async hasLoginForm(page: Page): Promise<boolean> {
      try {
        const count = await page
          .locator(
            [
              'input[type="password"]',
              'input[name="passwd"]',
              'input[name="password"]',
              'input[name="login"]',
            ].join(", "),
          )
          .count();
        return count > 0;
      } catch {
        return false;
      }
    }
  protected safeBrowserError(error: unknown): string {
      if (!(error instanceof Error) || !error.message.trim()) {
        return "Browser health-check failed";
      }
  
      return error.message
        .replace(/\s+/g, " ")
        .replace(/OAuth\s+\S+/gi, "OAuth [REDACTED]")
        .replace(/Authorization:\s*\S+/gi, "Authorization: [REDACTED]")
        .slice(0, 300);
    }
}
