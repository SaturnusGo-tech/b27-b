import { RedactionService } from "../../../src/shared/errors/services/redaction/redaction.service";

describe("structured log redaction", () => {
  it("removes sensitive values from log payloads", () => {
    const redaction = new RedactionService();
    const value = redaction.redact(
      "Authorization: Bearer abcdefghijklmnop email user@example.internal phone +7 999 123-45-67 url https://tracker.internal.example/path?token=raw cookie=sessionid=secret",
    );

    expect(value).not.toContain("abcdefghijklmnop");
    expect(value).not.toContain("user@example.internal");
    expect(value).not.toContain("+7 999 123-45-67");
    expect(value).not.toContain("tracker.internal.example");
    expect(value).not.toContain("sessionid=secret");
  });
});
