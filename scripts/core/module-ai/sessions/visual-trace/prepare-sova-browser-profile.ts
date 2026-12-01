import "dotenv/config";

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import type { Page } from "playwright";

const actor = readString("VISUAL_TRACE_BROWSER_ACTOR", "robot-sova-agent");
const profileDir = readRequiredPath("VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR");
const executablePath = resolveExecutablePath();
const healthcheckUrl = readString(
  "VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_URL",
  readString("VISUAL_TRACE_TRACKER_WEB_BASE_URL", "http://localhost:5001"),
);
const loginUrlPatterns = readCsv(
  "VISUAL_TRACE_ROBOT_BROWSER_LOGIN_URL_PATTERNS",
  ["login", "/auth"],
);
const timeoutMs = readPositiveInteger(
  "VISUAL_TRACE_ROBOT_BROWSER_PREPARE_TIMEOUT_MS",
  300_000,
);

void main();

async function main(): Promise<void> {
  mkdirSync(profileDir, { recursive: true });
  writeFileSync(join(profileDir, ".sova-browser-actor"), `${actor}\n`, "utf8");

  console.log(`Preparing Sova robot browser profile: ${profileDir}`);
  console.log(`Actor marker: ${actor}`);
  console.log(`Health-check URL: ${healthcheckUrl}`);
  console.log("A Chromium window will open. Login there as the Sova robot.");

  const context = await chromium.launchPersistentContext(profileDir, {
    executablePath,
    headless: false,
    viewport: { width: 1280, height: 720 },
    screen: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    env: process.env,
    args: [
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-features=Translate",
      "--profile-directory=Default",
    ],
    chromiumSandbox: true,
  });

  try {
    const page = context.pages()[0] ?? (await context.newPage());
    page.setDefaultNavigationTimeout(30_000);
    page.setDefaultTimeout(5_000);
    await page.goto(healthcheckUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    }).catch(() => undefined);

    const deadline = Date.now() + timeoutMs;
    let printedWaiting = false;
    while (Date.now() < deadline) {
      if (page.isClosed()) {
        throw new Error("Browser page was closed before the robot session became ready");
      }

      if (await isLoggedIn(page)) {
        console.log("Sova robot browser session is ready.");
        return;
      }

      if (!printedWaiting) {
        console.log("Waiting for robot login to complete...");
        printedWaiting = true;
      }
      await page.waitForTimeout(2_000);
    }

    throw new Error(
      `Timed out after ${timeoutMs}ms while waiting for robot browser login`,
    );
  } finally {
    await context.close().catch(() => undefined);
  }
}

async function isLoggedIn(page: Page): Promise<boolean> {
  const url = page.url().toLowerCase();
  if (loginUrlPatterns.some((pattern) => url.includes(pattern.toLowerCase()))) {
    return false;
  }

  try {
    const passwordInputs = await page
      .locator(
        [
          'input[type="password"]',
          'input[name="passwd"]',
          'input[name="password"]',
          'input[name="login"]',
        ].join(", "),
      )
      .count();
    return passwordInputs === 0;
  } catch {
    return false;
  }
}

function resolveExecutablePath(): string {
  const configured = readOptionalPath("VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH");
  if (configured) {
    if (existsSync(configured)) return configured;
    throw new Error(
      `VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH does not exist: ${configured}`,
    );
  }

  const bundled = chromium.executablePath();
  if (existsSync(bundled)) return bundled;
  throw new Error(
    "Chromium executable was not found. Configure VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH",
  );
}

function readRequiredPath(key: string): string {
  const value = readOptionalPath(key);
  if (!value) throw new Error(`${key} is required`);
  return value;
}

function readOptionalPath(key: string): string | null {
  const value = readOptionalString(key);
  if (!value) return null;
  if (value === "~") return homedir();
  return value
    .replace(/^~(?=\/|$)/, homedir())
    .replace(/^\$\{HOME\}(?=\/|$)/, homedir())
    .replace(/^\$HOME(?=\/|$)/, homedir());
}

function readString(key: string, fallback: string): string {
  return readOptionalString(key) ?? fallback;
}

function readOptionalString(key: string): string | null {
  const value = String(process.env[key] ?? "").trim();
  return value || null;
}

function readPositiveInteger(key: string, fallback: number): number {
  const raw = readOptionalString(key);
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${key} must be a positive integer`);
  }
  return parsed;
}

function readCsv(key: string, fallback: readonly string[]): readonly string[] {
  const raw = readOptionalString(key);
  if (!raw) return fallback;
  const parsed = raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : fallback;
}
