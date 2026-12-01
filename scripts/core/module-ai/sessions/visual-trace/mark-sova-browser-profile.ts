import "dotenv/config";

import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const actor = String(process.env.VISUAL_TRACE_BROWSER_ACTOR ?? "robot-sova-agent").trim();
const profileDir = readProfileDir();

mkdirSync(profileDir, { recursive: true });
writeFileSync(join(profileDir, ".sova-browser-actor"), `${actor}\n`, "utf8");

console.log(`Marked Sova robot browser profile: ${profileDir}`);
console.log(`Actor: ${actor}`);
console.log(
  "Next step: start visual trace once in headed mode and login this Chromium profile as the robot account.",
);

function readProfileDir(): string {
  const raw = String(process.env.VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR ?? "").trim();
  if (!raw) {
    throw new Error(
      "VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR is required. Example: $HOME/sova-browser-profile-robot-sova-agent",
    );
  }

  if (raw === "~") return homedir();
  return raw
    .replace(/^~(?=\/|$)/, homedir())
    .replace(/^\$\{HOME\}(?=\/|$)/, homedir())
    .replace(/^\$HOME(?=\/|$)/, homedir());
}
