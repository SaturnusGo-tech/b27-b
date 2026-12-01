import { createHash, createHmac } from "node:crypto";
import { createReadStream, type ReadStream } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";

import { Injectable, Optional } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { ResourceNotFoundError } from "../../../../../shared/errors/exceptions/not-found/not-found.error";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { DocumentationHttpResponse } from "../../../../../sub-modules/documentation/acquisition/types/documentation/documentation.types";
import { DocumentationHttpClientService } from "../../../../../sub-modules/documentation/acquisition/services/documentation-http-client/documentation-http-client.service";
import { DocumentationUrlPolicyService } from "../../../../../sub-modules/documentation/acquisition/services/documentation-url-policy/documentation-url-policy.service";
import type {
  VlmStoredVisualAsset,
  VlmVisualSourceCandidate,
} from "../../types/vlm-visual-source/vlm-visual-source.types";

type ObjectStorageCredentials = Readonly<{
  accessKeyId: string;
  secretAccessKey: string;
}>;

export type VlmStoredVisualAssetPreview = Readonly<{
  body: ReadStream | Readable;
  bytes: number;
  fileName: string;
  mimeType: string;
}>;

@Injectable()
export class VlmVisualAssetStoreService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly logger: StructuredLoggerService,
    @Optional() private readonly httpClient?: DocumentationHttpClientService,
    @Optional() private readonly urlPolicy?: DocumentationUrlPolicyService,
  ) {}

  async fetchAndStore(
    sessionId: string,
    source: VlmVisualSourceCandidate,
  ): Promise<VlmStoredVisualAsset> {
    this.assertDeclaredSize(source);
    const response = await this.fetchImage(source);
    this.assertImageResponse(response, source);
    const body = response.body;

    if (body.length > this.config.vlm.maxImageBytes) {
      throw new Error("VLM_IMAGE_TOO_LARGE");
    }

    const mimeType = this.resolveMimeType(response, source);
    const hash = createHash("sha256").update(body).digest("hex");
    const stored = await this.writeAsset(sessionId, source, hash, mimeType, body);

    this.logger.info("VLM visual source stored", {
      module: "core/module-ai/vlm",
      operation: "vlm_visual_asset_store",
      sessionId,
      sourceId: source.sourceId,
      taskKey: source.taskKey,
      sourceType: source.sourceType,
      mimeType,
      bytes: body.length,
      hash: hash.slice(0, 16),
      storage: stored.storage,
      localPath: stored.localPath,
      objectKey: stored.objectKey,
      hasPublicUrl: stored.publicUrl !== null,
      ...this.objectStorageDiagnostics(),
    });

    return {
      source,
      hash,
      mimeType,
      bytes: body.length,
      ...stored,
      base64: body.toString("base64"),
    };
  }

  public publicAssetUrl(
    sessionId: string,
    asset: VlmStoredVisualAsset,
  ): string {
    if (asset.storage === "object_storage" && asset.publicUrl) {
      return asset.publicUrl;
    }

    const path = `/api/analysis/vlm-assets/${encodeURIComponent(sessionId)}/${encodeURIComponent(
      asset.fileName,
    )}`;
    const apiBaseUrl = this.config.sovaApiPublicBaseUrl?.trim();
    if (!apiBaseUrl) return path;

    return `${apiBaseUrl.replace(/\/+$/, "")}${path}`;
  }

  public visualPreviewUrl(asset: VlmStoredVisualAsset): string {
    if (asset.storage === "object_storage" && asset.publicUrl) {
      return asset.publicUrl;
    }

    return `data:${this.safeInlineImageMimeType(asset.mimeType)};base64,${asset.base64}`;
  }

  async readStoredAsset(
    sessionId: string,
    fileName: string,
  ): Promise<VlmStoredVisualAssetPreview> {
    this.assertSafeSessionId(sessionId);
    const safeFileName = this.resolveSafeFileName(fileName);

    if (this.config.vlm.objectStorage.enabled) {
      try {
        return await this.readObjectStorageAsset(sessionId, safeFileName);
      } catch (error) {
        if (
          !(error instanceof ResourceNotFoundError) &&
          this.config.vlm.objectStorage.required
        ) {
          throw error;
        }

        if (!(error instanceof ResourceNotFoundError)) {
          const code =
            error instanceof Error ? error.message : "VLM_OBJECT_STORAGE_FAILED";
          this.logger.warn("VLM object storage read failed", {
            module: "core/module-ai/vlm",
            operation: "vlm_object_storage_read",
            sessionId,
            fileName: safeFileName,
            code,
            fallbackToLocal: true,
          });
        }
        // Old sessions and degraded S3 runs may still have local assets.
      }
    }

    const sessionDirectory = resolve(this.config.vlm.localAssetDir, sessionId);
    const assetPath = resolve(sessionDirectory, safeFileName);

    if (!assetPath.startsWith(`${sessionDirectory}${sep}`)) {
      throw new DomainValidationError(
        "VLM_ASSET_PATH_INVALID",
        "VLM visual asset path is invalid",
      );
    }

    let assetStat: Awaited<ReturnType<typeof stat>>;
    try {
      assetStat = await stat(assetPath);
    } catch {
      throw new ResourceNotFoundError("VLM visual asset");
    }

    if (!assetStat.isFile()) {
      throw new ResourceNotFoundError("VLM visual asset");
    }

    return {
      body: createReadStream(assetPath),
      bytes: assetStat.size,
      fileName: safeFileName,
      mimeType: this.resolveMimeTypeByFileName(safeFileName),
    };
  }

  private assertDeclaredSize(source: VlmVisualSourceCandidate): void {
    if (
      source.declaredSizeBytes !== null &&
      source.declaredSizeBytes > this.config.vlm.maxImageBytes
    ) {
      throw new Error("VLM_IMAGE_TOO_LARGE");
    }
  }

  private assertImageResponse(
    response: DocumentationHttpResponse,
    source: VlmVisualSourceCandidate,
  ): void {
    const header = response.contentType?.split(";")[0]?.trim();
    if (header?.startsWith("image/")) return;
    if (source.contentType?.split(";")[0]?.trim().startsWith("image/")) return;
    if ([".png", ".jpg", ".jpeg", ".webp"].includes(extname(source.name).toLowerCase())) {
      return;
    }

    throw new Error("VLM_IMAGE_CONTENT_TYPE_UNSUPPORTED");
  }

  private async fetchImage(
    source: VlmVisualSourceCandidate,
  ): Promise<DocumentationHttpResponse> {
    if (!this.httpClient || !this.urlPolicy) {
      throw new ExternalSourceError(
        "VLM_IMAGE_FETCH_NOT_CONFIGURED",
        "VLM image fetch security boundary is not configured",
      );
    }

    let target = await this.urlPolicy.assertSafe(source.url, {
      allowHttp: this.config.vlm.allowHttpImageUrls,
    });

    for (
      let redirectCount = 0;
      redirectCount <= this.config.documentLimits.maxRedirects;
      redirectCount += 1
    ) {
      const response = await this.httpClient.get(target);

      if (this.isRedirect(response.statusCode) && response.location) {
        if (redirectCount >= this.config.documentLimits.maxRedirects) {
          throw new ExternalSourceError(
            "VLM_IMAGE_REDIRECT_LIMIT",
            "VLM image redirect limit was exceeded",
          );
        }

        target = await this.urlPolicy.assertSafe(
          new URL(response.location, target.url).toString(),
          { allowHttp: this.config.vlm.allowHttpImageUrls },
        );
        continue;
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw new ExternalSourceError(
          "VLM_IMAGE_FETCH_FAILED",
          "VLM image source could not be read",
          { status: response.statusCode },
        );
      }

      return response;
    }

    throw new ExternalSourceError(
      "VLM_IMAGE_REDIRECT_LIMIT",
      "VLM image redirect limit was exceeded",
    );
  }

  private resolveMimeType(
    response: DocumentationHttpResponse,
    source: VlmVisualSourceCandidate,
  ): string {
    const header = response.contentType?.split(";")[0]?.trim();
    if (header?.startsWith("image/")) return header;
    if (source.contentType?.startsWith("image/")) {
      return source.contentType.split(";")[0]?.trim() ?? "image/jpeg";
    }
    if (source.name.toLowerCase().endsWith(".png")) return "image/png";
    if (source.name.toLowerCase().endsWith(".webp")) return "image/webp";
    return "image/jpeg";
  }

  private isRedirect(status: number): boolean {
    return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
  }

  private async writeLocalAsset(
    sessionId: string,
    source: VlmVisualSourceCandidate,
    hash: string,
    body: Buffer,
  ): Promise<Readonly<{
    storage: "local";
    fileName: string;
    localPath: string;
    objectKey: null;
    publicUrl: null;
  }>> {
    const directory = join(this.config.vlm.localAssetDir, sessionId);
    await mkdir(directory, { recursive: true });

    const extension = this.resolveFileExtension(source.name, "application/octet-stream");
    const fileName = `${hash.slice(0, 24)}${extension}`;
    const localPath = join(directory, fileName);
    await writeFile(localPath, body);
    return {
      storage: "local",
      fileName,
      localPath,
      objectKey: null,
      publicUrl: null,
    };
  }

  private async writeAsset(
    sessionId: string,
    source: VlmVisualSourceCandidate,
    hash: string,
    mimeType: string,
    body: Buffer,
  ): Promise<Readonly<{
    storage: "local" | "object_storage";
    fileName: string;
    localPath: string | null;
    objectKey: string | null;
    publicUrl: string | null;
  }>> {
    if (!this.config.vlm.objectStorage.enabled) {
      this.logger.info("VLM object storage disabled; storing visual source locally", {
        module: "core/module-ai/vlm",
        operation: "vlm_object_storage_skipped",
        sessionId,
        sourceId: source.sourceId,
        taskKey: source.taskKey,
        ...this.objectStorageDiagnostics(),
      });

      return this.writeLocalAsset(sessionId, source, hash, body);
    }

    try {
      return await this.writeObjectStorageAsset(
        sessionId,
        source,
        hash,
        mimeType,
        body,
      );
    } catch (error) {
      const code = error instanceof Error ? error.message : "VLM_OBJECT_STORAGE_FAILED";
      const fallbackToLocal = this.config.vlm.objectStorage.uploadFallbackEnabled;
      this.logger.warn("VLM object storage upload failed", {
        module: "core/module-ai/vlm",
        operation: "vlm_object_storage_upload",
        sessionId,
        sourceId: source.sourceId,
        taskKey: source.taskKey,
        code,
        fallbackToLocal,
        ...this.objectStorageDiagnostics(),
      });

      if (!fallbackToLocal) {
        throw error;
      }

      return this.writeLocalAsset(sessionId, source, hash, body);
    }
  }

  private async writeObjectStorageAsset(
    sessionId: string,
    source: VlmVisualSourceCandidate,
    hash: string,
    mimeType: string,
    body: Buffer,
  ): Promise<Readonly<{
    storage: "object_storage";
    fileName: string;
    localPath: null;
    objectKey: string;
    publicUrl: string | null;
  }>> {
    const bucket = this.requireObjectStorageBucket();
    const fileName = `${hash.slice(0, 24)}${this.resolveFileExtension(
      source.name,
      mimeType,
    )}`;
    const objectKey = this.objectStorageKey(sessionId, fileName);
    const url = this.objectStorageUrl(bucket, objectKey);
    const payloadHash = createHash("sha256").update(body).digest("hex");
    const headers = this.objectStorageHeaders("PUT", url, {
      "Cache-Control": "private, max-age=86400",
      "Content-Length": String(body.length),
      "Content-Type": mimeType,
      "X-Amz-Content-Sha256": payloadHash,
    });
    const response = await fetch(url, {
      method: "PUT",
      headers,
      body: body as unknown as BodyInit,
    });

    if (!response.ok) {
      throw new Error(`VLM_OBJECT_STORAGE_UPLOAD_HTTP_${response.status}`);
    }

    return {
      storage: "object_storage",
      fileName,
      localPath: null,
      objectKey,
      publicUrl: this.publicObjectStorageUrl(objectKey),
    };
  }

  private async readObjectStorageAsset(
    sessionId: string,
    fileName: string,
  ): Promise<VlmStoredVisualAssetPreview> {
    const bucket = this.requireObjectStorageBucket();
    const objectKey = this.objectStorageKey(sessionId, fileName);
    const url = this.objectStorageUrl(bucket, objectKey);
    const headers = this.objectStorageHeaders("GET", url, {
      Accept: "image/png,image/jpeg,image/webp,image/*;q=0.8",
      "X-Amz-Content-Sha256": "UNSIGNED-PAYLOAD",
    });
    const response = await fetch(url, { headers });

    if (response.status === 404) {
      throw new ResourceNotFoundError("VLM visual asset");
    }

    if (!response.ok) {
      throw new Error(`VLM_OBJECT_STORAGE_FETCH_HTTP_${response.status}`);
    }

    const body = Buffer.from(await response.arrayBuffer());

    return {
      body: Readable.from(body),
      bytes: body.length,
      fileName,
      mimeType:
        response.headers.get("content-type")?.split(";")[0]?.trim() ??
        this.resolveMimeTypeByFileName(fileName),
    };
  }

  private objectStorageKey(sessionId: string, fileName: string): string {
    return [this.config.vlm.objectStorage.prefix, sessionId, fileName]
      .filter(Boolean)
      .join("/");
  }

  private objectStorageUrl(bucket: string, objectKey: string): string {
    return [
      this.config.vlm.objectStorage.endpoint,
      encodeURIComponent(bucket),
      ...objectKey.split("/").map((part) => encodeURIComponent(part)),
    ].join("/");
  }

  private publicObjectStorageUrl(objectKey: string): string | null {
    const baseUrl = this.config.vlm.objectStorage.publicBaseUrl;
    if (!baseUrl) return null;

    return [
      baseUrl,
      ...objectKey.split("/").map((part) => encodeURIComponent(part)),
    ].join("/");
  }

  private objectStorageDiagnostics(): Record<string, boolean | string | null> {
    const objectStorage = this.config.vlm.objectStorage;
    const accessKeyId = objectStorage.accessKeyId?.trim();
    const secretAccessKey = objectStorage.secretAccessKey?.trim();
    return {
      objectStorageEnabled: objectStorage.enabled,
      objectStorageRequired: objectStorage.required,
      objectStorageUploadFallbackEnabled: objectStorage.uploadFallbackEnabled,
      objectStorageAuthMode: objectStorage.authMode,
      objectStorageEndpoint: objectStorage.endpoint,
      objectStorageBucket: objectStorage.bucket?.trim() || null,
      hasObjectStoragePublicBaseUrl: Boolean(objectStorage.publicBaseUrl?.trim()),
      hasObjectStorageIamToken: Boolean(objectStorage.iamToken?.trim()),
      hasObjectStorageStaticKeys: Boolean(accessKeyId && secretAccessKey),
    };
  }

  private requireObjectStorageBucket(): string {
    const bucket = this.config.vlm.objectStorage.bucket?.trim();
    if (bucket) return bucket;
    throw new Error("VLM_OBJECT_STORAGE_BUCKET_MISSING");
  }

  private objectStorageHeaders(
    method: "GET" | "PUT",
    rawUrl: string,
    headers: Record<string, string>,
  ): Record<string, string> {
    if (
      this.config.vlm.objectStorage.authMode === "iam_bearer" ||
      this.shouldFallbackToIamBearer()
    ) {
      const token = this.requireObjectStorageIamToken();
      return {
        ...headers,
        Authorization: `Bearer ${token}`,
      };
    }

    return this.signObjectStorageRequest(method, rawUrl, headers);
  }

  private shouldFallbackToIamBearer(): boolean {
    const token = this.config.vlm.objectStorage.iamToken?.trim();
    if (!token) return false;

    const accessKeyId = this.config.vlm.objectStorage.accessKeyId?.trim();
    const secretAccessKey = this.config.vlm.objectStorage.secretAccessKey?.trim();
    return !accessKeyId || !secretAccessKey;
  }

  private signObjectStorageRequest(
    method: "GET" | "PUT",
    rawUrl: string,
    inputHeaders: Record<string, string>,
  ): Record<string, string> {
    const credentials = this.requireObjectStorageStaticCredentials();
    const url = new URL(rawUrl);
    const now = new Date();
    const amzDate = this.formatAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const region = this.config.vlm.objectStorage.region;
    const service = "s3";
    const headers: Record<string, string> = {
      ...inputHeaders,
      Host: url.host,
      "X-Amz-Date": amzDate,
    };
    const canonicalHeaders = Object.entries(headers)
      .map(([key, value]) => [key.toLowerCase(), String(value).trim()] as const)
      .sort(([left], [right]) => left.localeCompare(right));
    const signedHeaders = canonicalHeaders.map(([key]) => key).join(";");
    const payloadHash =
      headers["X-Amz-Content-Sha256"] ??
      headers["x-amz-content-sha256"] ??
      "UNSIGNED-PAYLOAD";
    const canonicalRequest = [
      method,
      url.pathname,
      url.searchParams.toString(),
      canonicalHeaders.map(([key, value]) => `${key}:${value}\n`).join(""),
      signedHeaders,
      payloadHash,
    ].join("\n");
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      createHash("sha256").update(canonicalRequest).digest("hex"),
    ].join("\n");
    const signingKey = this.awsSignatureKey(
      credentials.secretAccessKey,
      dateStamp,
      region,
      service,
    );
    const signature = createHmac("sha256", signingKey)
      .update(stringToSign)
      .digest("hex");

    return {
      ...headers,
      Authorization: [
        `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${credentialScope}`,
        `SignedHeaders=${signedHeaders}`,
        `Signature=${signature}`,
      ].join(", "),
    };
  }

  private awsSignatureKey(
    secretAccessKey: string,
    dateStamp: string,
    region: string,
    service: string,
  ): Buffer {
    const dateKey = createHmac("sha256", `AWS4${secretAccessKey}`)
      .update(dateStamp)
      .digest();
    const dateRegionKey = createHmac("sha256", dateKey).update(region).digest();
    const dateRegionServiceKey = createHmac("sha256", dateRegionKey)
      .update(service)
      .digest();
    return createHmac("sha256", dateRegionServiceKey)
      .update("aws4_request")
      .digest();
  }

  private formatAmzDate(date: Date): string {
    return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  }

  private requireObjectStorageStaticCredentials(): ObjectStorageCredentials {
    const accessKeyId = this.config.vlm.objectStorage.accessKeyId?.trim();
    const secretAccessKey = this.config.vlm.objectStorage.secretAccessKey?.trim();
    if (accessKeyId && secretAccessKey) {
      return { accessKeyId, secretAccessKey };
    }
    throw new Error("VLM_OBJECT_STORAGE_STATIC_KEYS_MISSING");
  }

  private requireObjectStorageIamToken(): string {
    const token = this.config.vlm.objectStorage.iamToken?.trim();
    if (token) return token;
    throw new Error("VLM_OBJECT_STORAGE_IAM_TOKEN_MISSING");
  }

  private resolveFileExtension(sourceName: string, mimeType: string): string {
    const extension = extname(sourceName).toLowerCase();
    if ([".png", ".jpg", ".jpeg", ".webp"].includes(extension)) {
      return extension;
    }
    if (mimeType === "image/png") return ".png";
    if (mimeType === "image/webp") return ".webp";
    if (mimeType === "image/jpeg") return ".jpg";
    return ".img";
  }

  private safeInlineImageMimeType(mimeType: string): string {
    const normalized = mimeType.split(";")[0]?.trim().toLowerCase();
    if (normalized === "image/png") return "image/png";
    if (normalized === "image/jpeg") return "image/jpeg";
    if (normalized === "image/webp") return "image/webp";
    return "image/png";
  }

  private assertSafeSessionId(sessionId: string): void {
    if (
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        sessionId,
      )
    ) {
      return;
    }

    throw new DomainValidationError(
      "VLM_ASSET_SESSION_ID_INVALID",
      "VLM visual asset session id is invalid",
    );
  }

  private resolveSafeFileName(fileName: string): string {
    const normalized = basename(fileName.trim());
    if (/^[a-f0-9]{24}\.(?:png|jpe?g|webp|img)$/i.test(normalized)) {
      return normalized;
    }

    throw new DomainValidationError(
      "VLM_ASSET_FILE_NAME_INVALID",
      "VLM visual asset file name is invalid",
    );
  }

  private resolveMimeTypeByFileName(fileName: string): string {
    const extension = extname(fileName).toLowerCase();
    if (extension === ".png") return "image/png";
    if (extension === ".webp") return "image/webp";
    if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
    return "image/jpeg";
  }
}
