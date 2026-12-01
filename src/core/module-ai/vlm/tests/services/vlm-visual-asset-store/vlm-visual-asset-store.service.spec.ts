import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { VlmVisualAssetStoreService } from "../../../services/vlm-visual-asset-store/vlm-visual-asset-store.service";
import type { VlmVisualSourceCandidate } from "../../../types/vlm-visual-source/vlm-visual-source.types";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type { StructuredLoggerService } from "../../../../../../shared/observability/services/structured-logger/structured-logger.service";

describe("VlmVisualAssetStoreService", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("stores VLM images in SOVA Object Storage with IAM bearer auth", async () => {
    const image = Buffer.from("image-body");
    const hash = createHash("sha256").update(image).digest("hex");
    const expectedFileName = `${hash.slice(0, 24)}.png`;
    const expectedObjectKey = `vlm-images/${SESSION_ID}/${expectedFileName}`;
    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        expect(String(input)).toBe(
          `https://s3.amazonaws.com/sova-prod-images/vlm-images/${SESSION_ID}/${expectedFileName}`,
        );
        const headers = init.headers as Record<string, string>;
        expect(headers).toMatchObject({
          "Content-Type": "image/png",
          "X-Amz-Content-Sha256": createHash("sha256")
            .update(image)
            .digest("hex"),
        });
        expect(headers.Authorization).toBe("Bearer iam-token");
        expect(headers["X-Amz-Date"]).toBeUndefined();
        expect(Buffer.from(init.body as Buffer)).toEqual(image);
        return new Response(null, { status: 200 });
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const service = makeService(makeConfig(), makeLogger(), image);
    const asset = await service.fetchAndStore(SESSION_ID, makeSource());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(asset.storage).toBe("object_storage");
    expect(asset.fileName).toBe(expectedFileName);
    expect(asset.localPath).toBeNull();
    expect(asset.objectKey).toBe(expectedObjectKey);
    expect(service.publicAssetUrl(SESSION_ID, asset)).toBe(
      `http://localhost:3000/api/analysis/vlm-assets/${SESSION_ID}/${expectedFileName}`,
    );
  });

  it("returns a direct Object Storage public URL when the object has one", () => {
    const service = new VlmVisualAssetStoreService(makeConfig(), makeLogger());
    const asset = {
      source: makeSource(),
      hash: "hash",
      mimeType: "image/png",
      bytes: 10,
      storage: "object_storage" as const,
      fileName: "abcdefabcdefabcdefabcdef.png",
      localPath: null,
      objectKey: `vlm-images/${SESSION_ID}/abcdefabcdefabcdefabcdef.png`,
      publicUrl:
        `https://sova-prod-images.s3.us-east-1.amazonaws.com/vlm-images/${SESSION_ID}/abcdefabcdefabcdefabcdef.png`,
      base64: "",
    };

    expect(service.publicAssetUrl(SESSION_ID, asset)).toBe(
      `https://sova-prod-images.s3.us-east-1.amazonaws.com/vlm-images/${SESSION_ID}/abcdefabcdefabcdefabcdef.png`,
    );
    expect(service.visualPreviewUrl(asset)).toBe(
      `https://sova-prod-images.s3.us-east-1.amazonaws.com/vlm-images/${SESSION_ID}/abcdefabcdefabcdefabcdef.png`,
    );
  });

  it("returns an inline Base64 data URL for visual previews without a public Object Storage URL", () => {
    const service = new VlmVisualAssetStoreService(makeConfig(), makeLogger());
    const body = Buffer.from("image-body");

    expect(service.visualPreviewUrl({
      source: makeSource(),
      hash: "hash",
      mimeType: "image/png",
      bytes: body.length,
      storage: "local",
      fileName: "abcdefabcdefabcdefabcdef.png",
      localPath: `tmp/vlm-assets/${SESSION_ID}/abcdefabcdefabcdefabcdef.png`,
      objectKey: null,
      publicUrl: null,
      base64: body.toString("base64"),
    })).toBe(`data:image/png;base64,${body.toString("base64")}`);
  });

  it("builds Object Storage website URLs without duplicating the bucket name", async () => {
    const image = Buffer.from("image-body");
    const hash = createHash("sha256").update(image).digest("hex");
    const expectedFileName = `${hash.slice(0, 24)}.png`;
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return new Response(null, { status: 200 });
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const config = makeConfig();
    const mutableConfig = config as unknown as {
      vlm: {
        objectStorage: {
          publicBaseUrl: string;
        };
      };
    };
    mutableConfig.vlm.objectStorage.publicBaseUrl =
      "https://sova-prod-images.s3.us-east-1.amazonaws.com";

    const service = makeService(config, makeLogger(), image);
    const asset = await service.fetchAndStore(SESSION_ID, makeSource());
    const expectedPublicUrl =
      `https://sova-prod-images.s3.us-east-1.amazonaws.com/vlm-images/${SESSION_ID}/${expectedFileName}`;

    expect(asset.storage).toBe("object_storage");
    expect(asset.publicUrl).toBe(expectedPublicUrl);
    expect(service.publicAssetUrl(SESSION_ID, asset)).toBe(expectedPublicUrl);
  });

  it("logs Object Storage diagnostics when storing a visual source", async () => {
    const image = Buffer.from("image-body");
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return new Response(null, { status: 200 });
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const logger = makeLogger();
    const service = makeService(makeConfig(), logger, image);
    await service.fetchAndStore(SESSION_ID, makeSource());

    expect(logger.info).toHaveBeenCalledWith(
      "VLM visual source stored",
      expect.objectContaining({
        storage: "object_storage",
        objectStorageEnabled: true,
        objectStorageRequired: false,
        objectStorageUploadFallbackEnabled: true,
        objectStorageAuthMode: "iam_bearer",
        objectStorageEndpoint: "https://s3.amazonaws.com",
        objectStorageBucket: "sova-prod-images",
        hasObjectStoragePublicBaseUrl: false,
        hasObjectStorageIamToken: true,
        hasObjectStorageStaticKeys: false,
      }),
    );
  });

  it("stores locally and logs the reason when Object Storage is disabled", async () => {
    const image = Buffer.from("image-body");
    const config = makeConfig();
    const mutableConfig = config as unknown as {
      vlm: {
        objectStorage: {
          enabled: boolean;
        };
      };
    };
    mutableConfig.vlm.objectStorage.enabled = false;

    const logger = makeLogger();
    const service = makeService(config, logger, image);
    const asset = await service.fetchAndStore(SESSION_ID, makeSource());

    expect(asset.storage).toBe("local");
    expect(asset.objectKey).toBeNull();
    expect(logger.info).toHaveBeenCalledWith(
      "VLM object storage disabled; storing visual source locally",
      expect.objectContaining({
        operation: "vlm_object_storage_skipped",
        objectStorageEnabled: false,
        objectStorageAuthMode: "iam_bearer",
        objectStorageBucket: "sova-prod-images",
      }),
    );
    expect(logger.info).toHaveBeenCalledWith(
      "VLM visual source stored",
      expect.objectContaining({
        storage: "local",
        objectKey: null,
        hasPublicUrl: false,
        objectStorageEnabled: false,
      }),
    );
  });

  it("reads stored VLM images back from Object Storage through the backend endpoint with IAM bearer auth", async () => {
    const image = Buffer.from("stored-image");
    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(
        `https://s3.amazonaws.com/sova-prod-images/vlm-images/${SESSION_ID}/abcdefabcdefabcdefabcdef.png`,
      );
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe("Bearer iam-token");
      expect(headers["X-Amz-Content-Sha256"]).toBe("UNSIGNED-PAYLOAD");
      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const service = new VlmVisualAssetStoreService(makeConfig(), makeLogger());
    const preview = await service.readStoredAsset(
      SESSION_ID,
      "abcdefabcdefabcdefabcdef.png",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(preview.bytes).toBe(image.length);
    expect(preview.fileName).toBe("abcdefabcdefabcdefabcdef.png");
    expect(preview.mimeType).toBe("image/png");
  });

  it("falls back to local preview when optional IAM token is missing", async () => {
    const image = Buffer.from("local-stored-image");
    const fileName = "abcdefabcdefabcdefabcdef.png";
    const config = makeConfig();
    const mutableConfig = config as unknown as {
      vlm: {
        objectStorage: {
          iamToken: string;
        };
      };
    };
    mutableConfig.vlm.objectStorage.iamToken = "";
    await mkdir(join(config.vlm.localAssetDir, SESSION_ID), { recursive: true });
    await writeFile(join(config.vlm.localAssetDir, SESSION_ID, fileName), image);

    const logger = makeLogger();
    const service = new VlmVisualAssetStoreService(config, logger);
    const preview = await service.readStoredAsset(SESSION_ID, fileName);

    expect(preview.bytes).toBe(image.length);
    expect(preview.fileName).toBe(fileName);
    expect(preview.mimeType).toBe("image/png");
    expect(logger.warn).toHaveBeenCalledWith(
      "VLM object storage read failed",
      expect.objectContaining({
        code: "VLM_OBJECT_STORAGE_IAM_TOKEN_MISSING",
        fallbackToLocal: true,
      }),
    );
  });

  it("falls back to IAM bearer when legacy static mode is present without static keys", async () => {
    const image = Buffer.from("image-body");
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        const headers = init.headers as Record<string, string>;
        expect(headers.Authorization).toBe("Bearer iam-token");
        return new Response(null, { status: 200 });
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const config = makeConfig();
    const mutableConfig = config as unknown as {
      vlm: {
        objectStorage: {
          authMode: "static_keys";
          accessKeyId: string;
          secretAccessKey: string;
        };
      };
    };
    mutableConfig.vlm.objectStorage.authMode = "static_keys";
    mutableConfig.vlm.objectStorage.accessKeyId = "";
    mutableConfig.vlm.objectStorage.secretAccessKey = "";

    const service = makeService(config, makeLogger(), image);
    const asset = await service.fetchAndStore(SESSION_ID, makeSource());

    expect(asset.storage).toBe("object_storage");
  });

  it("can still use static keys when they are explicitly configured", async () => {
    const image = Buffer.from("image-body");
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        const headers = init.headers as Record<string, string>;
        expect(headers.Authorization).toMatch(
          /^AWS4-HMAC-SHA256 Credential=access-key\/\d{8}\/ru-central1\/s3\/aws4_request, SignedHeaders=/,
        );
        expect(headers.Authorization).toContain("Signature=");
        expect(headers["X-Amz-Date"]).toMatch(/^\d{8}T\d{6}Z$/);
        return new Response(null, { status: 200 });
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const config = makeConfig();
    const mutableConfig = config as unknown as {
      vlm: {
        objectStorage: {
          authMode: "static_keys";
          accessKeyId: string;
          secretAccessKey: string;
        };
      };
    };
    mutableConfig.vlm.objectStorage.authMode = "static_keys";
    mutableConfig.vlm.objectStorage.accessKeyId = "access-key";
    mutableConfig.vlm.objectStorage.secretAccessKey = "secret-key";

    const service = makeService(config, makeLogger(), image);
    const asset = await service.fetchAndStore(SESSION_ID, makeSource());

    expect(asset.storage).toBe("object_storage");
  });

  it("falls back to local storage so VLM generation can continue when Object Storage upload fails", async () => {
    const image = Buffer.from("image-body");
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return new Response("forbidden", { status: 403 });
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const logger = makeLogger();
    const service = makeService(makeConfig(), logger, image);
    const asset = await service.fetchAndStore(SESSION_ID, makeSource());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(asset.storage).toBe("local");
    expect(asset.localPath).toContain(asset.fileName);
    expect(asset.objectKey).toBeNull();
    expect(logger.warn).toHaveBeenCalledWith(
      "VLM object storage upload failed",
      expect.objectContaining({
        code: "VLM_OBJECT_STORAGE_UPLOAD_HTTP_403",
        fallbackToLocal: true,
      }),
    );
  });

  it("falls back to local storage when Object Storage is required but upload fallback is enabled", async () => {
    const image = Buffer.from("image-body");
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        throw new Error("fetch failed");
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const config = makeConfig();
    const mutableConfig = config as unknown as {
      vlm: {
        objectStorage: {
          required: boolean;
          uploadFallbackEnabled: boolean;
        };
      };
    };
    mutableConfig.vlm.objectStorage.required = true;
    mutableConfig.vlm.objectStorage.uploadFallbackEnabled = true;

    const logger = makeLogger();
    const service = makeService(config, logger, image);
    const asset = await service.fetchAndStore(SESSION_ID, makeSource());

    expect(asset.storage).toBe("local");
    expect(asset.base64).toBe(image.toString("base64"));
    expect(logger.warn).toHaveBeenCalledWith(
      "VLM object storage upload failed",
      expect.objectContaining({
        code: "fetch failed",
        fallbackToLocal: true,
      }),
    );
  });

  it("keeps strict Object Storage upload mode when upload fallback is disabled", async () => {
    const image = Buffer.from("image-body");
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") {
        throw new Error("fetch failed");
      }

      return new Response(image, {
        status: 200,
        headers: { "content-type": "image/png" },
      });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const config = makeConfig();
    const mutableConfig = config as unknown as {
      vlm: {
        objectStorage: {
          required: boolean;
          uploadFallbackEnabled: boolean;
        };
      };
    };
    mutableConfig.vlm.objectStorage.required = true;
    mutableConfig.vlm.objectStorage.uploadFallbackEnabled = false;

    const logger = makeLogger();
    const service = makeService(config, logger, image);

    await expect(service.fetchAndStore(SESSION_ID, makeSource())).rejects.toThrow(
      "fetch failed",
    );
    expect(logger.warn).toHaveBeenCalledWith(
      "VLM object storage upload failed",
      expect.objectContaining({
        code: "fetch failed",
        fallbackToLocal: false,
      }),
    );
  });
});

const SESSION_ID = "01812e0d-21ad-4b99-b706-1ec93bcd215a";

function makeConfig(): AppConfigService {
  return {
    vlm: {
      allowHttpImageUrls: false,
      maxImageBytes: 5_242_880,
      requestTimeoutMs: 1_000,
      localAssetDir: join(tmpdir(), "sova-vlm-assets-test"),
      objectStorage: {
        enabled: true,
        endpoint: "https://s3.amazonaws.com",
        bucket: "sova-prod-images",
        prefix: "vlm-images",
        authMode: "iam_bearer",
        accessKeyId: null,
        secretAccessKey: null,
        region: "ru-central1",
        iamToken: "iam-token",
        publicBaseUrl: null,
        required: false,
        uploadFallbackEnabled: true,
      },
    },
    trackerOauthToken: "tracker-token",
    sovaApiPublicBaseUrl: "http://localhost:3000",
    wiki: {
      oauthToken: null,
    },
    documentLimits: {
      maxRedirects: 4,
    },
  } as unknown as AppConfigService;
}

function makeLogger(): StructuredLoggerService {
  return {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  } as unknown as StructuredLoggerService;
}

function makeService(
  config: AppConfigService,
  logger: StructuredLoggerService,
  image: Buffer,
): VlmVisualAssetStoreService {
  return new VlmVisualAssetStoreService(
    config,
    logger,
    {
      get: jest.fn(async () => ({
        body: image,
        contentType: "image/png",
        location: null,
        statusCode: 200,
      })),
    } as never,
    {
      assertSafe: jest.fn(async (rawUrl: string) => ({
        addresses: ["93.158.134.3"],
        url: new URL(rawUrl),
      })),
    } as never,
  );
}

function makeSource(): VlmVisualSourceCandidate {
  return {
    sourceId: "source-1",
    parentSourceId: "tracker:EXAMPLE-1",
    taskKey: "EXAMPLE-1",
    sourceType: "image_attachment",
    url: "https://issues.example.org/api/attachments/screen.png",
    name: "screen.png",
    contentType: "image/png",
    declaredSizeBytes: 100,
    contextLabel: null,
    contextText: null,
  };
}
