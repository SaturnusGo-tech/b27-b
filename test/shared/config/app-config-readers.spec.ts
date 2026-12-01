import { homedir } from "node:os";

import { readOptionalPath } from "../../../src/shared/config/services/app-config-readers/app-config-readers";

describe("readOptionalPath", () => {
  const KEY = "SOVA_TEST_PATH_VAR";

  afterEach(() => {
    delete process.env[KEY];
  });

  it("returns null when unset or empty", () => {
    expect(readOptionalPath(KEY)).toBeNull();
    process.env[KEY] = "   ";
    expect(readOptionalPath(KEY)).toBeNull();
  });

  it("expands a leading $HOME, ${HOME} and ~", () => {
    const home = homedir();

    process.env[KEY] = "$HOME/sova-chromium-profile";
    expect(readOptionalPath(KEY)).toBe(`${home}/sova-chromium-profile`);

    process.env[KEY] = "${HOME}/sova-chromium-profile";
    expect(readOptionalPath(KEY)).toBe(`${home}/sova-chromium-profile`);

    process.env[KEY] = "~/sova-chromium-profile";
    expect(readOptionalPath(KEY)).toBe(`${home}/sova-chromium-profile`);

    process.env[KEY] = "~";
    expect(readOptionalPath(KEY)).toBe(home);
  });

  it("leaves absolute and unrelated values untouched", () => {
    process.env[KEY] = "/Applications/Chromium.app/Contents/MacOS/Chromium";
    expect(readOptionalPath(KEY)).toBe("/Applications/Chromium.app/Contents/MacOS/Chromium");

    // Does not expand $HOME in the middle of a path (only a leading anchor).
    process.env[KEY] = "/data/$HOME/x";
    expect(readOptionalPath(KEY)).toBe("/data/$HOME/x");
  });
});
