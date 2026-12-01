import { Injectable } from "@nestjs/common";
import { existsSync, lstatSync, readFileSync, readlinkSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import type { Page } from "playwright";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";

export type AnalysisLaunchedBrowser = Readonly<{
  browser: import("playwright").Browser | null;
  context: import("playwright").BrowserContext;
  page: import("playwright").Page;
  persistent: boolean;
}>;
import { AnalysisBrowserLauncherServiceFlow06Base } from "./flow-06/analysis-browser-launcher-flow-06.base";

@Injectable()
export class AnalysisBrowserLauncherService extends AnalysisBrowserLauncherServiceFlow06Base {
  public constructor(protected readonly config: AppConfigService) {
      super();
    }
}
