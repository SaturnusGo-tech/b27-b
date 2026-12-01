import { WikiSlugPolicyService } from "../../../src/sub-modules/wiki/services/wiki-slug-policy/wiki-slug-policy.service";
import type { AppConfigService } from "../../../src/shared/config/services/app-config/app-config.service";

describe("WikiSlugPolicyService", () => {
  it("normalizes workspace paths and issue keys to lowercase slugs", () => {
    const policy = createPolicy();

    expect(
      policy.normalizeSlug(
        "/docs/QUEUE-123/",
      ),
    ).toBe(
      "docs/queue-123",
    );
  });

  it("allows page slugs under the configured root after normalization", () => {
    const policy = createPolicy();

    expect(() =>
      policy.assertWriteAllowed(
        "docs",
        "docs/QUEUE-123",
      ),
    ).not.toThrow();
  });
});

function createPolicy(): WikiSlugPolicyService {
  return new WikiSlugPolicyService({
    wiki: {
      writeEnabled: true,
      allowedRootSlugs: [
        "docs",
      ],
    },
  } as unknown as AppConfigService);
}
