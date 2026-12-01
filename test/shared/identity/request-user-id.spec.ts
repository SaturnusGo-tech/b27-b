import type { AppConfigService } from "../../../src/shared/config/services/app-config/app-config.service";
import { RequestUserIdService } from "../../../src/shared/identity/services/request-user-id/request-user-id.service";

function service(token: string | null, production = false) {
  return new RequestUserIdService({ workspace: { userId: "local", name: "Local", token }, runtime: { production } } as AppConfigService);
}

describe("workspace identity", () => {
  it("ignores supplied user IDs in local mode", async () => {
    await expect(service(null).resolveForEventStream({ "x-sova-user": "other" }, "other")).resolves.toBe("local");
  });

  it("requires a trusted proxy token and valid user ID in production", async () => {
    const users = service("test-secret", true);
    await expect(users.resolve({ "x-sova-user": "alice" })).rejects.toMatchObject({ httpStatus: 401 });
    await expect(users.resolve({ authorization: "Bearer test-secret" })).rejects.toThrow();
    await expect(users.resolve({ authorization: "Bearer test-secret", "x-sova-user": "alice smith" })).rejects.toThrow();
    await expect(users.resolveProfile({ authorization: "Bearer test-secret", "x-sova-user": "alice" })).resolves.toEqual({
      userId: "alice", login: "alice", displayName: "alice",
    });
  });
});
