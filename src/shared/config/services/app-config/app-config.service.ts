import { Injectable } from "@nestjs/common";
import type {
  AppConfig,
  TmsKnowledgeSourceConfig,
} from "../../types/app-config/app-config.types";
import { ConfigurationError } from "../../../errors/exceptions/configuration/configuration.error";
import {
  assertAiProvider,
  assertHistoryFallbackUserId,
  assertHttpBodyLimit,
  assertWebAppBaseUrl,
} from "../../validators/app-config/app-config.validators";
import {
  csvOrDefault,
  readBoolean,
  readNonNegativeInteger,
  readOptionalPath,
  readOptionalString,
  readPositiveInteger,
  readRequiredString,
  readStringUnion,
  splitCsv,
  splitCsvWithHomePaths,
} from "../app-config-readers/app-config-readers";

const trimTrailingSlashes = (value: string): string => value.replace(/\/+$/, "");

const readVlmObjectStorageToken = (): string | null =>
  readOptionalString("VLM_OBJECT_STORAGE_IAM_TOKEN");

const readVlmObjectStorageAuthMode = (): "static_keys" | "iam_bearer" => {
  const explicitMode = readOptionalString("VLM_OBJECT_STORAGE_AUTH_MODE");
  if (explicitMode) {
    return readStringUnion(
      "VLM_OBJECT_STORAGE_AUTH_MODE",
      ["static_keys", "iam_bearer"] as const,
      "iam_bearer",
    );
  }

  return readVlmObjectStorageToken() ? "iam_bearer" : "static_keys";
};

const normalizeVlmObjectStoragePrefix = (raw: string | null): string => {
  const value = (raw ?? "vlm-images")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");

  if (!value) return "vlm-images";
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,255}$/.test(value)) {
    throw new ConfigurationError(
      "VLM_OBJECT_STORAGE_PREFIX must contain only letters, digits, dots, underscores, slashes, or hyphens",
    );
  }

  return value;
};

const readTmsKnowledgeSources = (): readonly TmsKnowledgeSourceConfig[] =>
  splitCsv(readOptionalString("TMS_KNOWLEDGE_SOURCES")).map((raw) => {
    const [label, projectId, workspace, webUrl, explicitPath] = raw
      .split("|")
      .map((part) => part.trim());

    if (!label || !projectId) {
      throw new ConfigurationError(
        "TMS_KNOWLEDGE_SOURCES items must use format label|projectId|workspace|webUrl",
      );
    }

    return {
      label,
      projectId,
      workspace: workspace || null,
      webUrl:
        webUrl ||
        `/api/workspace/projects/${encodeURIComponent(projectId)}`,
      testCasesPath: explicitPath || `/api/workspace/projects/${encodeURIComponent(projectId)}`,
    } as const;
  });

@Injectable()
export class AppConfigService implements AppConfig {
  readonly runtime = {
    nodeEnv: readOptionalString("NODE_ENV") ?? "development",
    production: (readOptionalString("NODE_ENV") ?? "development") === "production",
  } as const;
  readonly port = readPositiveInteger("PORT", 3000);
  readonly corsAllowedOrigins = splitCsv(readOptionalString("CORS_ALLOW_ORIGINS"));
  readonly security = {
    requestBodyLimit: assertHttpBodyLimit(
      readOptionalString("SOVA_REQUEST_BODY_LIMIT") ?? "2mb",
    ),
    rateLimitEnabled: readBoolean("SOVA_RATE_LIMIT_ENABLED", true),
    rateLimitWindowMs: readPositiveInteger("SOVA_RATE_LIMIT_WINDOW_MS", 60_000),
    rateLimitMaxRequests: readPositiveInteger("SOVA_RATE_LIMIT_MAX_REQUESTS", 600),
    trustProxyHops: readNonNegativeInteger("SOVA_TRUST_PROXY_HOPS", 0),
    metricsToken: readOptionalString("SOVA_INTERNAL_METRICS_TOKEN"),
    cspEnabled: readBoolean("SOVA_SECURITY_CSP_ENABLED", true),
    hstsEnabled: readBoolean("SOVA_SECURITY_HSTS_ENABLED", true),
    hstsMaxAgeSeconds: readPositiveInteger(
      "SOVA_SECURITY_HSTS_MAX_AGE_SECONDS",
      31_536_000,
    ),
  } as const;
  readonly postgres = {
    host: readRequiredString("POSTGRES_HOST"),
    port: readPositiveInteger("POSTGRES_PORT", 5432),
    database: readRequiredString("POSTGRES_DATABASE"),
    user: readRequiredString("POSTGRES_USER"),
    password: readRequiredString("POSTGRES_PASSWORD"),
    ssl: readBoolean("POSTGRES_SSL", false),
    sslRejectUnauthorized: readBoolean(
      "POSTGRES_SSL_REJECT_UNAUTHORIZED",
      true,
    ),
    poolSize: readPositiveInteger("POSTGRES_POOL_SIZE", 10),
    connectionTimeoutMs: readPositiveInteger(
      "POSTGRES_CONNECTION_TIMEOUT_MS",
      5_000,
    ),
    idleTimeoutMs: readPositiveInteger("POSTGRES_IDLE_TIMEOUT_MS", 30_000),
  } as const;
  readonly workspace = {
    userId: assertHistoryFallbackUserId(readOptionalString("SOVA_WORKSPACE_USER_ID") ?? "local-workspace"),
    name: readOptionalString("SOVA_WORKSPACE_NAME") ?? "SOVA Workspace",
    token: readOptionalString("SOVA_ACCESS_TOKEN"),
    catalogPath: readOptionalPath("SOVA_WORKSPACE_CATALOG"),
  } as const;
  readonly openRouterApiKey = readRequiredString("OPENROUTER_API_KEY");
  readonly ai = {
    provider: assertAiProvider(readOptionalString("AI_PROVIDER") ?? "external"),
    token: this.openRouterApiKey,
    baseUrl: "https://openrouter.ai/api/v1",
    authScheme: "bearer" as const,
    externalModelId: readOptionalString("AI_EXTERNAL_MODEL_ID") ?? "external:auto",
    externalSovereignModelIds: csvOrDefault("AI_EXTERNAL_SOVEREIGN_MODEL_IDS", [
      "gpt-5.5",
      "claude-opus-4-7",
      "claude-sonnet-4-6",
      "gpt-5.4",
      "gpt-5.2",
    ]),
    externalReviewModelIds: csvOrDefault("AI_EXTERNAL_REVIEW_MODEL_IDS", [
      "gpt-5.5",
      "claude-opus-4-7",
      "claude-opus-4-6",
      "claude-sonnet-4-6",
      "gpt-5.4",
      "gpt-5.2",
    ]),
    externalTestCasesModelIds: csvOrDefault("AI_EXTERNAL_TEST_CASES_MODEL_IDS", [
      "gpt-5.5",
      "claude-sonnet-4-6",
      "gpt-5.4",
      "gpt-5.2",
      "claude-opus-4-6",
      "claude-opus-4-7",
    ]),
    externalQaSummaryModelIds: csvOrDefault("AI_EXTERNAL_QA_SUMMARY_MODEL_IDS", [
      "claude-sonnet-4-6",
      "gpt-5.5",
      "gpt-5.4",
      "claude-opus-4-7",
    ]),
    externalBusinessDocumentationModelIds: csvOrDefault("AI_EXTERNAL_BUSINESS_DOCUMENTATION_MODEL_IDS", [
      "claude-sonnet-4-6",
      "claude-opus-4-6",
      "gpt-5.5",
      "gpt-5.2",
    ]),
    externalFinalReviewModelIds: csvOrDefault("AI_EXTERNAL_FINAL_REVIEW_MODEL_IDS", [
      "gpt-5.5",
      "claude-opus-4-7",
    ]),
    externalAcceptanceEnabled: readBoolean("AI_EXTERNAL_ACCEPTANCE_ENABLED", true),
    externalAcceptanceRequired: readBoolean("AI_EXTERNAL_ACCEPTANCE_REQUIRED", false),
    externalAcceptanceModelId:
      readOptionalString("AI_EXTERNAL_ACCEPTANCE_MODEL_ID") ??
      (readOptionalString("AI_EXTERNAL_MODEL_ID") === "external:auto"
        ? null
        : readOptionalString("AI_EXTERNAL_MODEL_ID")) ??
      "gpt-5.5",
    externalAcceptanceModelIds: csvOrDefault("AI_EXTERNAL_ACCEPTANCE_MODEL_IDS", [
      readOptionalString("AI_EXTERNAL_ACCEPTANCE_MODEL_ID") ?? "gpt-5.5",
      "claude-opus-4-7",
    ]),
    externalAcceptanceMaxPromptChars: readPositiveInteger(
      "AI_EXTERNAL_ACCEPTANCE_MAX_PROMPT_CHARS",
      260_000,
    ),
    externalAcceptanceSkipOversizedPrompt: readBoolean(
      "AI_EXTERNAL_ACCEPTANCE_SKIP_OVERSIZED_PROMPT",
      true,
    ),
    internalModelId: readOptionalString("AI_INTERNAL_MODEL_ID") ??
      "glm-4-7",
    internalCoderModelId: readOptionalString("AI_INTERNAL_CODER_MODEL_ID") ??
      "qwen3-coder-480b-a35b-runtime",
    internalSovereignModelId:
      readOptionalString("AI_INTERNAL_SOVEREIGN_MODEL_ID") ??
      "glm-4-7",
    internalReviewModelId:
      readOptionalString("AI_INTERNAL_REVIEW_MODEL_ID") ??
      readOptionalString("AI_INTERNAL_SOVEREIGN_MODEL_ID") ??
      "glm-4-7",
    internalTestCasesModelId:
      readOptionalString("AI_INTERNAL_TEST_CASES_MODEL_ID") ??
      "glm-4-7",
    internalFallbackModelId:
      readOptionalString("AI_INTERNAL_FALLBACK_MODEL_ID") ??
      "deepseek-v3-1-terminus",
    internalSovereignModelIds: csvOrDefault("AI_INTERNAL_SOVEREIGN_MODEL_IDS", [
      readOptionalString("AI_INTERNAL_SOVEREIGN_MODEL_ID") ?? "glm-4-7",
      readOptionalString("AI_INTERNAL_FALLBACK_MODEL_ID") ??
        "deepseek-v3-1-terminus",
    ]),
    internalReviewModelIds: csvOrDefault("AI_INTERNAL_REVIEW_MODEL_IDS", [
      readOptionalString("AI_INTERNAL_REVIEW_MODEL_ID") ?? "glm-4-7",
      readOptionalString("AI_INTERNAL_FALLBACK_MODEL_ID") ??
        "deepseek-v3-1-terminus",
    ]),
    internalTestCasesModelIds: csvOrDefault("AI_INTERNAL_TEST_CASES_MODEL_IDS", [
      readOptionalString("AI_INTERNAL_TEST_CASES_MODEL_ID") ?? "glm-4-7",
      readOptionalString("AI_INTERNAL_FALLBACK_MODEL_ID") ??
        "deepseek-v3-1-terminus",
    ]),
    transportRetryAttempts: readPositiveInteger("AI_TRANSPORT_RETRY_ATTEMPTS", 3),
    transportRetryBaseDelayMs: readPositiveInteger(
      "AI_TRANSPORT_RETRY_BASE_DELAY_MS",
      750,
    ),
    orchestration: {
      enabled: readBoolean("AI_ORCHESTRATION_ENABLED", true),
      maxParallelChunks: readPositiveInteger(
        "AI_ORCHESTRATION_MAX_PARALLEL_CHUNKS",
        4,
      ),
      maxParallelChunksPerModel: readPositiveInteger(
        "AI_ORCHESTRATION_MAX_PARALLEL_CHUNKS_PER_MODEL",
        1,
      ),
      finalReviewEnabled: readBoolean(
        "AI_ORCHESTRATION_FINAL_REVIEW_ENABLED",
        true,
      ),
      requireHealthyPrimaryModels: readBoolean(
        "AI_ORCHESTRATION_REQUIRE_HEALTHY_PRIMARY_MODELS",
        true,
      ),
    },
    largeEpic: {
      enabled: readBoolean("AI_LARGE_EPIC_MODE_ENABLED", true),
      sourceThreshold: readPositiveInteger(
        "AI_LARGE_EPIC_SOURCE_THRESHOLD",
        80,
      ),
      globalConcurrency: readPositiveInteger(
        "AI_LARGE_EPIC_GLOBAL_CONCURRENCY",
        2,
      ),
      perModelConcurrency: readPositiveInteger(
        "AI_LARGE_EPIC_PER_MODEL_CONCURRENCY",
        1,
      ),
      disableParallelArtifactStreams: readBoolean(
        "AI_LARGE_EPIC_DISABLE_PARALLEL_ARTIFACT_STREAMS",
        true,
      ),
      enableCheckpoints: readBoolean(
        "AI_LARGE_EPIC_ENABLE_CHECKPOINTS",
        true,
      ),
      resumeFailedChunks: readBoolean(
        "AI_LARGE_EPIC_RESUME_FAILED_CHUNKS",
        true,
      ),
      testCasesAfterReview: readBoolean(
        "AI_LARGE_EPIC_TEST_CASES_AFTER_REVIEW",
        true,
      ),
      docsAfterTestCases: readBoolean(
        "AI_LARGE_EPIC_DOCS_AFTER_TEST_CASES",
        true,
      ),
      artifactCooldownMs: readNonNegativeInteger(
        "AI_STAGED_ARTIFACT_COOLDOWN_MS",
        0,
      ),
      maxChunkAttempts: readPositiveInteger(
        "AI_LARGE_EPIC_MAX_CHUNK_ATTEMPTS",
        2,
      ),
      disableFallbackOnRateLimit: readBoolean(
        "AI_LARGE_EPIC_DISABLE_FALLBACK_ON_RATE_LIMIT",
        true,
      ),
      pauseOnProviderQuotaExhaustion: readBoolean(
        "AI_LARGE_EPIC_PAUSE_ON_PROVIDER_QUOTA_EXHAUSTION",
        true,
      ),
      quotaResumeMaxAttempts: readPositiveInteger(
        "AI_LARGE_EPIC_QUOTA_RESUME_MAX_ATTEMPTS",
        12,
      ),
    },
    providerReadiness: {
      enabled: readBoolean("AI_PROVIDER_PREFLIGHT_ENABLED", true),
      endpointPath: readOptionalString("AI_PROVIDER_PREFLIGHT_ENDPOINT_PATH") ??
        "/key",
      timeoutMs: readPositiveInteger("AI_PROVIDER_PREFLIGHT_TIMEOUT_MS", 4_000),
      freshnessMs: readPositiveInteger("AI_PROVIDER_PREFLIGHT_FRESHNESS_MS", 15_000),
      retryDelayMs: readPositiveInteger("AI_PROVIDER_PREFLIGHT_RETRY_DELAY_MS", 10_000),
      maxWaitMs: readPositiveInteger("AI_PROVIDER_PREFLIGHT_MAX_WAIT_MS", 300_000),
      waitMaxDelayMs: readPositiveInteger(
        "AI_PROVIDER_PREFLIGHT_MAX_RETRY_DELAY_MS",
        60_000,
      ),
    },
    backpressure: {
      enabled: readBoolean("AI_PROVIDER_BACKPRESSURE_ENABLED", true),
      rateLimitCooldownMs: readPositiveInteger(
        "AI_PROVIDER_RATE_LIMIT_COOLDOWN_MS",
        60_000,
      ),
      quotaExhaustedCooldownMs: readPositiveInteger(
        "AI_PROVIDER_QUOTA_EXHAUSTED_COOLDOWN_MS",
        3_600_000,
      ),
      transportFailureCooldownMs: readPositiveInteger(
        "AI_PROVIDER_TRANSPORT_FAILURE_COOLDOWN_MS",
        180_000,
      ),
    },
  } as const;
  readonly aiDiagnostics = {
    enabled: readBoolean("AI_HEALTHCHECK_ENABLED", true),
    onStartupEnabled: readBoolean("AI_HEALTHCHECK_ON_STARTUP_ENABLED", true),
    providerScope: readStringUnion(
      "AI_HEALTHCHECK_PROVIDER_SCOPE",
      ["internal", "external", "all"] as const,
      "all",
    ),
    concurrency: readPositiveInteger("AI_HEALTHCHECK_CONCURRENCY", 2),
    intervalMs: readPositiveInteger("AI_HEALTHCHECK_INTERVAL_MS", 180_000),
    timeoutMs: readPositiveInteger("AI_HEALTHCHECK_TIMEOUT_MS", 15_000),
    runtimeTtlMs: readPositiveInteger("AI_RUNTIME_PROBLEM_TTL_MS", 86_400_000),
    maxProblems: readPositiveInteger("AI_PROBLEM_MAX_ITEMS", 80),
    models: splitCsv(readOptionalString("AI_HEALTHCHECK_MODELS")),
  } as const;
  readonly sovaWebAppBaseUrl = assertWebAppBaseUrl(
    readRequiredString("SOVA_WEB_APP_BASE_URL"),
  );
  readonly sovaApiPublicBaseUrl = readOptionalString("SOVA_API_PUBLIC_BASE_URL")
    ? assertWebAppBaseUrl(readOptionalString("SOVA_API_PUBLIC_BASE_URL") ?? "")
    : null;
  readonly trackerApiBaseUrl = `${this.sovaApiPublicBaseUrl ?? this.sovaWebAppBaseUrl}/api/workspace`;
  readonly analysisLimits = {
    maxTrackerReferences: readPositiveInteger(
      "ANALYSIS_MAX_TRACKER_REFERENCES",
      1_000,
    ),
    maxTraversalDepth: readPositiveInteger(
      "ANALYSIS_MAX_TRAVERSAL_DEPTH",
      50,
    ),
    maxTasksPerSession: readPositiveInteger(
      "ANALYSIS_MAX_TASKS_PER_SESSION",
      10_000,
    ),
    maxRelatedTasksPerNode: readPositiveInteger(
      "ANALYSIS_MAX_RELATED_TASKS_PER_NODE",
      5_000,
    ),
    maxPromotedLinkedTasks: readPositiveInteger(
      "ANALYSIS_MAX_PROMOTED_LINKED_TASKS",
      100,
    ),
    maxPromotedLinkedTasksPerNode: readPositiveInteger(
      "ANALYSIS_MAX_PROMOTED_LINKED_TASKS_PER_NODE",
      16,
    ),
    linkedTaskPromotionMinScore: readPositiveInteger(
      "ANALYSIS_LINKED_TASK_PROMOTION_MIN_SCORE",
      4,
    ),
    maxSourceContextChars: readPositiveInteger(
      "ANALYSIS_MAX_SOURCE_CONTEXT_CHARS",
      1_600_000,
    ),
  } as const;
  readonly trackerLimits = {
    requestTimeoutMs: readPositiveInteger("TRACKER_REQUEST_TIMEOUT_MS", 12_000),
    maxCommentsPerIssue: readPositiveInteger(
      "TRACKER_MAX_COMMENTS_PER_ISSUE",
      5_000,
    ),
    maxCommentChars: readPositiveInteger("TRACKER_MAX_COMMENT_CHARS", 20_000),
    maxDescriptionChars: readPositiveInteger(
      "TRACKER_MAX_DESCRIPTION_CHARS",
      120_000,
    ),
    maxHistoryEventsPerIssue: readPositiveInteger(
      "TRACKER_MAX_HISTORY_EVENTS_PER_ISSUE",
      500,
    ),
    maxHistorySignalsPerIssue: readPositiveInteger(
      "TRACKER_MAX_HISTORY_SIGNALS_PER_ISSUE",
      40,
    ),
    maxHistoryValueChars: readPositiveInteger(
      "TRACKER_MAX_HISTORY_VALUE_CHARS",
      240,
    ),
    maxProjectIssuesPerReference: readPositiveInteger(
      "TRACKER_MAX_PROJECT_ISSUES_PER_REFERENCE",
      250,
    ),
    maxProjectCommentsPerReference: readPositiveInteger(
      "TRACKER_MAX_PROJECT_COMMENTS_PER_REFERENCE",
      100,
    ),
  } as const;
  readonly documentLimits = {
    requestTimeoutMs: readPositiveInteger("DOCUMENT_REQUEST_TIMEOUT_MS", 30_000),
    maxRedirects: readPositiveInteger("DOCUMENT_MAX_REDIRECTS", 4),
    maxBytes: readPositiveInteger("DOCUMENT_MAX_BYTES", 5_242_880),
    maxTextChars: readPositiveInteger("DOCUMENT_MAX_TEXT_CHARS", 300_000),
    allowHttpUrls: readBoolean("DOCUMENT_ALLOW_HTTP_URLS", false),
    fetchMaxAttempts: readPositiveInteger("DOCUMENT_FETCH_MAX_ATTEMPTS", 2),
    fetchRetryBaseDelayMs: readPositiveInteger(
      "DOCUMENT_FETCH_RETRY_BASE_DELAY_MS",
      750,
    ),
    linkFollowEnabled: readBoolean("DOCUMENT_LINK_FOLLOW_ENABLED", true),
    linkFollowMaxPerScope: readPositiveInteger(
      "DOCUMENT_LINK_FOLLOW_MAX_PER_SCOPE",
      30,
    ),
    linkFollowMaxCandidatesPerSource: readPositiveInteger(
      "DOCUMENT_LINK_FOLLOW_MAX_CANDIDATES_PER_SOURCE",
      40,
    ),
    linkFollowMinScore: readPositiveInteger(
      "DOCUMENT_LINK_FOLLOW_MIN_SCORE",
      4,
    ),
    linkFollowCommentMinScore: readPositiveInteger(
      "DOCUMENT_LINK_FOLLOW_COMMENT_MIN_SCORE",
      7,
    ),
  } as const;
  readonly wiki = {
    writeEnabled: readBoolean("SOVA_DOCUMENT_EXPORT_ENABLED", true),
    allowedRootSlugs: csvOrDefault("SOVA_DOCUMENT_ROOTS", ["docs"]),
    summaryPreview: {
      enabled: readBoolean("SOVA_DOCUMENT_SUMMARY_ENABLED", true),
      rootSlug:
        readOptionalString("SOVA_DOCUMENT_SUMMARY_ROOT") ??
        "docs",
    },
  } as const;
  readonly tms = {
    publicationEnabled: readBoolean("SOVA_TEST_EXPORT_ENABLED", true),
    projectId: readOptionalString("SOVA_TEST_PROJECT") ?? "demo",
    maxCasesPerPublication: readPositiveInteger("SOVA_TEST_EXPORT_LIMIT", 100),
    knowledge: {
      enabled: readBoolean("TMS_KNOWLEDGE_ENABLED", false),
      sources: readTmsKnowledgeSources(),
      maxCasesPerSource: readPositiveInteger(
        "TMS_KNOWLEDGE_MAX_CASES_PER_SOURCE",
        160,
      ),
      maxFiltersPerSource: readPositiveInteger(
        "TMS_KNOWLEDGE_MAX_FILTERS_PER_SOURCE",
        3,
      ),
      maxMatches: readPositiveInteger("TMS_KNOWLEDGE_MAX_MATCHES", 18),
      minScore: readPositiveInteger("TMS_KNOWLEDGE_MIN_SCORE", 4),
      allowUnfilteredFallback: readBoolean(
        "TMS_KNOWLEDGE_ALLOW_UNFILTERED_FALLBACK",
        false,
      ),
      debugLogsEnabled: readBoolean("TMS_KNOWLEDGE_DEBUG_LOGS_ENABLED", false),
    },
  } as const;
  readonly agentMcpTools = {
    enabled: readBoolean("AI_AGENT_MCP_TOOLS_ENABLED", true),
    manifestPath: readOptionalPath("AI_AGENT_TOOL_CONFIG_PATH") ?? null,
    manifestRequired: readBoolean(
      "AI_AGENT_TOOL_CONFIG_REQUIRED",
      Boolean(readOptionalPath("AI_AGENT_TOOL_CONFIG_PATH")),
    ),
    tracker: {
      enabled: true, serverName: "sova-issues", transport: "internal_boundary", url: null,
      command: null, args: [], readonlyMode: false, mutableOperationsEnabled: true,
    },
    wiki: {
      enabled: true, serverName: "sova-documents", transport: "internal_boundary", url: null,
      command: null, args: [], readonlyMode: !this.wiki.writeEnabled, mutableOperationsEnabled: this.wiki.writeEnabled,
    },
    tms: {
      enabled: true, serverName: "sova-test-cases", transport: "internal_boundary", url: null,
      command: null, args: [], readonlyMode: !this.tms.publicationEnabled, mutableOperationsEnabled: this.tms.publicationEnabled,
    },
    figma: this.futureMcpToolConfig("FIGMA", "figma-mcp"),
    miro: this.futureMcpToolConfig("MIRO", "miro-mcp"),
    devtools: this.futureMcpToolConfig("DEVTOOLS", "sova-devtools-mcp"),
    vlm: {
      enabled: readBoolean(
        "VLM_MCP_AGENT_TOOL_ENABLED",
        readBoolean("VLM_ENABLED", false),
      ),
      serverName: readOptionalString("VLM_MCP_SERVER_NAME") ?? "sova-vlm-tool",
      transport: this.readMcpTransport("VLM_MCP_TRANSPORT", "internal_boundary"),
      url: readOptionalString("VLM_MCP_URL") ?? null,
      command: readOptionalPath("VLM_MCP_COMMAND") ?? null,
      args: splitCsvWithHomePaths(readOptionalString("VLM_MCP_ARGS")),
      readonlyMode: true,
      mutableOperationsEnabled: false,
    },
  } as const;
  readonly vlm = {
    enabled: readBoolean("VLM_ENABLED", false),
    model: readOptionalString("OPENROUTER_VISION_MODEL") ?? "google/gemini-2.5-flash",
    requestTimeoutMs: readPositiveInteger("VLM_REQUEST_TIMEOUT_MS", 300_000),
    maxImagesPerScope: readPositiveInteger("VLM_MAX_IMAGES_PER_SCOPE", 60),
    maxImagesPerRequest: readPositiveInteger("VLM_MAX_IMAGES_PER_REQUEST", 4),
    maxImageBytes: readPositiveInteger("VLM_MAX_IMAGE_BYTES", 5_242_880),
    maxTotalRequestBytes: readPositiveInteger(
      "VLM_MAX_TOTAL_REQUEST_BYTES",
      20_000_000,
    ),
    allowHttpImageUrls: readBoolean("VLM_ALLOW_HTTP_IMAGE_URLS", false),
    debugLogsEnabled: readBoolean("VLM_DEBUG_LOGS_ENABLED", false),
    localAssetDir: readOptionalPath("VLM_LOCAL_ASSET_DIR") ?? "tmp/vlm-assets",
    objectStorage: {
      enabled: readBoolean("VLM_OBJECT_STORAGE_ENABLED", false),
      endpoint: trimTrailingSlashes(
        readOptionalString("VLM_OBJECT_STORAGE_ENDPOINT") ??
          "https://s3.amazonaws.com",
      ),
      bucket: readOptionalString("VLM_OBJECT_STORAGE_BUCKET"),
      prefix: normalizeVlmObjectStoragePrefix(
        readOptionalString("VLM_OBJECT_STORAGE_PREFIX"),
      ),
      authMode: readVlmObjectStorageAuthMode(),
      accessKeyId: readOptionalString("VLM_OBJECT_STORAGE_ACCESS_KEY_ID"),
      secretAccessKey: readOptionalString("VLM_OBJECT_STORAGE_SECRET_ACCESS_KEY"),
      region: readOptionalString("VLM_OBJECT_STORAGE_REGION") ?? "us-east-1",
      iamToken: readVlmObjectStorageToken(),
      publicBaseUrl: readOptionalString("VLM_OBJECT_STORAGE_PUBLIC_BASE_URL")
        ? trimTrailingSlashes(
            readOptionalString("VLM_OBJECT_STORAGE_PUBLIC_BASE_URL") ?? "",
          )
        : null,
      required: readBoolean("VLM_OBJECT_STORAGE_REQUIRED", false),
      uploadFallbackEnabled: readBoolean(
        "VLM_OBJECT_STORAGE_UPLOAD_FALLBACK_ENABLED",
        true,
      ),
    },
  } as const;
  readonly openAiLimits = {
    requestTimeoutMs: readPositiveInteger("OPENAI_REQUEST_TIMEOUT_MS", 180_000),
    externalReasoningRequestTimeoutMs: readPositiveInteger(
      "AI_EXTERNAL_REASONING_REQUEST_TIMEOUT_MS",
      600_000,
    ),
    internalReasoningRequestTimeoutMs: readPositiveInteger(
      "AI_INTERNAL_REASONING_REQUEST_TIMEOUT_MS",
      240_000,
    ),
    maxOutputTokens: readPositiveInteger("OPENAI_MAX_OUTPUT_TOKENS", 24_000),
  } as const;
  readonly requirementsReview = {
    chunkingEnabled: readBoolean("ANALYSIS_REVIEW_CHUNKING_ENABLED", true),
    chunkMinSourceCount: readPositiveInteger(
      "ANALYSIS_REVIEW_CHUNK_MIN_SOURCE_COUNT",
      45,
    ),
    chunkMaxSources: readPositiveInteger(
      "ANALYSIS_REVIEW_CHUNK_MAX_SOURCES",
      30,
    ),
    chunkMaxSourceContextChars: readPositiveInteger(
      "ANALYSIS_REVIEW_CHUNK_MAX_SOURCE_CONTEXT_CHARS",
      260_000,
    ),
    qaFocusLlmEnabled: readBoolean(
      "AI_REQUIREMENTS_REVIEW_QA_FOCUS_LLM_ENABLED",
      true,
    ),
    qaFocusLlmMaxPromptChars: readPositiveInteger(
      "AI_REQUIREMENTS_REVIEW_QA_FOCUS_LLM_MAX_PROMPT_CHARS",
      180_000,
    ),
    findingBudget: {
      maxFindings: readPositiveInteger("AI_REQUIREMENTS_REVIEW_MAX_FINDINGS", 48),
      maxFindingsPerChunk: readPositiveInteger(
        "AI_REQUIREMENTS_REVIEW_MAX_FINDINGS_PER_CHUNK",
        12,
      ),
    },
  } as const;
  readonly testCases = {
    chunkingEnabled: readBoolean("ANALYSIS_TEST_CASES_CHUNKING_ENABLED", true),
    chunkMinSourceCount: readPositiveInteger(
      "ANALYSIS_TEST_CASES_CHUNK_MIN_SOURCE_COUNT",
      35,
    ),
    chunkMaxSources: readPositiveInteger(
      "ANALYSIS_TEST_CASES_CHUNK_MAX_SOURCES",
      12,
    ),
    chunkMaxSourceContextChars: readPositiveInteger(
      "ANALYSIS_TEST_CASES_CHUNK_MAX_SOURCE_CONTEXT_CHARS",
      80_000,
    ),
    chunkMaxEvidenceSegments: readPositiveInteger(
      "ANALYSIS_TEST_CASES_CHUNK_MAX_EVIDENCE_SEGMENTS",
      36,
    ),
    losslessEvidenceChunkingEnabled: readBoolean(
      "AI_TEST_CASES_LOSSLESS_EVIDENCE_CHUNKING_ENABLED",
      false,
    ),
    generationBudget: {
      minCount: readPositiveInteger("AI_TEST_CASES_MIN_COUNT", 1),
      targetCount: readPositiveInteger("AI_TEST_CASES_TARGET_COUNT", 18),
      maxCount: readPositiveInteger("AI_TEST_CASES_MAX_COUNT", 30),
      maxCasesPerChunk: readPositiveInteger("AI_TEST_CASES_CHUNK_MAX_COUNT", 8),
      maxGenerationChunks: readPositiveInteger("AI_TEST_CASES_MAX_GENERATION_CHUNKS", 12),
    },
  } as const;
  readonly analysisExecution = {
    workerEnabled: readBoolean("ANALYSIS_WORKER_ENABLED", true),
    pollIntervalMs: readPositiveInteger("ANALYSIS_WORKER_POLL_INTERVAL_MS", 500),
    heartbeatIntervalMs: readPositiveInteger(
      "ANALYSIS_JOB_HEARTBEAT_INTERVAL_MS",
      5_000,
    ),
    leaseMs: readPositiveInteger("ANALYSIS_JOB_LEASE_MS", 30_000),
    maxAttempts: readPositiveInteger("ANALYSIS_JOB_MAX_ATTEMPTS", 3),
    retryBaseDelayMs: readPositiveInteger(
      "ANALYSIS_JOB_RETRY_BASE_DELAY_MS",
      2_000,
    ),
    staleRecoveryBatchSize: readPositiveInteger(
      "ANALYSIS_STALE_JOB_RECOVERY_BATCH_SIZE",
      20,
    ),
    concurrency: readPositiveInteger("ANALYSIS_WORKER_CONCURRENCY", 1),
  } as const;
  readonly analysisAgent = {
    enabled: readBoolean("AI_AGENT_MODE_ENABLED", true),
    maxSteps: readPositiveInteger("AI_AGENT_MAX_STEPS", 8),
    reasoningRuntimeEnabled: readBoolean(
      "AI_AGENT_REASONING_RUNTIME_ENABLED",
      true,
    ),
    reasoningMaxDecisionsPerScope: readPositiveInteger(
      "AI_AGENT_REASONING_MAX_DECISIONS_PER_SCOPE",
      32,
    ),
    reasoningDecisionTimeoutMs: readPositiveInteger(
      "AI_AGENT_REASONING_DECISION_TIMEOUT_MS",
      1_200,
    ),
    visibleReasoningDecisionTimeoutMs: readPositiveInteger(
      "AI_AGENT_VISIBLE_REASONING_DECISION_TIMEOUT_MS",
      500,
    ),
    browserActionsEnabled: readBoolean("AI_AGENT_BROWSER_ACTIONS_ENABLED", false),
    browserWalkthroughMaxTasks: readPositiveInteger(
      "AI_AGENT_BROWSER_WALKTHROUGH_MAX_TASKS",
      12,
    ),
    browserWalkthroughMaxCommentsPerTask: readPositiveInteger(
      "AI_AGENT_BROWSER_WALKTHROUGH_MAX_COMMENTS_PER_TASK",
      3,
    ),
    browserWalkthroughMaxHistoryItemsPerTask: readPositiveInteger(
      "AI_AGENT_BROWSER_WALKTHROUGH_MAX_HISTORY_ITEMS_PER_TASK",
      3,
    ),
    browserWalkthroughMaxDocuments: readPositiveInteger(
      "AI_AGENT_BROWSER_WALKTHROUGH_MAX_DOCUMENTS",
      4,
    ),
    safeClicksEnabled: readBoolean("AI_AGENT_BROWSER_SAFE_CLICKS_ENABLED", true),
  } as const;
  readonly visualTrace = {
    enabled: readBoolean("VISUAL_TRACE_ENABLED", false),
    pollIntervalMs: readPositiveInteger("VISUAL_TRACE_POLL_INTERVAL_MS", 1_200),
    replayFrameMs: readPositiveInteger("VISUAL_TRACE_REPLAY_FRAME_MS", 900),
    liveFrameMs: readPositiveInteger("VISUAL_TRACE_LIVE_FRAME_MS", 250),
    replayBatchSize: readPositiveInteger("VISUAL_TRACE_REPLAY_BATCH_SIZE", 200),
    navigationTimeoutMs: readPositiveInteger("VISUAL_TRACE_NAVIGATION_TIMEOUT_MS", 12_000),
    screenshotTimeoutMs: readPositiveInteger("VISUAL_TRACE_SCREENSHOT_TIMEOUT_MS", 5_000),
    viewportWidth: readPositiveInteger("VISUAL_TRACE_VIEWPORT_WIDTH", 1280),
    viewportHeight: readPositiveInteger("VISUAL_TRACE_VIEWPORT_HEIGHT", 720),
    deviceScaleFactor: readPositiveInteger("VISUAL_TRACE_DEVICE_SCALE_FACTOR", 1),
    streamFps: Math.min(
      30,
      Math.max(1, readPositiveInteger("VISUAL_TRACE_STREAM_FPS", 15)),
    ),
    streamJpegQuality: Math.min(
      100,
      Math.max(1, readPositiveInteger("VISUAL_TRACE_JPEG_QUALITY", 76)),
    ),
    streamMaxWidth: readPositiveInteger("VISUAL_TRACE_STREAM_MAX_WIDTH", 1280),
    streamMaxHeight: readPositiveInteger("VISUAL_TRACE_STREAM_MAX_HEIGHT", 720),
    streamWsMaxBufferedBytes: readPositiveInteger(
      "VISUAL_TRACE_WS_MAX_BUFFERED_BYTES",
      2_097_152,
    ),
    streamTokenTtlMs: readPositiveInteger("VISUAL_TRACE_STREAM_TOKEN_TTL_MS", 30_000),
    streamIdleCloseMs: readPositiveInteger("VISUAL_TRACE_STREAM_IDLE_CLOSE_MS", 15_000),
    inPageOverlayEnabled: readBoolean("VISUAL_TRACE_IN_PAGE_OVERLAY_ENABLED", false),
    liveAgentOverlayEnabled: readBoolean("VISUAL_TRACE_LIVE_AGENT_OVERLAY_ENABLED", true),
    screenshotFallbackEnabled: readBoolean("VISUAL_TRACE_SCREENSHOT_FALLBACK_ENABLED", true),
    trackerWebBaseUrl:
      readOptionalString("VISUAL_TRACE_TRACKER_WEB_BASE_URL") ??
      `${this.trackerApiBaseUrl}/issues`,
    wikiWebBaseUrl:
      readOptionalString("VISUAL_TRACE_WIKI_WEB_BASE_URL") ??
      this.sovaWebAppBaseUrl,
    tmsWebBaseUrl:
      readOptionalString("VISUAL_TRACE_TMS_WEB_BASE_URL") ??
      this.sovaWebAppBaseUrl,
    figmaWebBaseUrl:
      readOptionalString("VISUAL_TRACE_FIGMA_WEB_BASE_URL") ??
      "https://www.figma.com",
    miroWebBaseUrl:
      readOptionalString("VISUAL_TRACE_MIRO_WEB_BASE_URL") ??
      "https://miro.com",
    vlmWebBaseUrl:
      readOptionalString("VISUAL_TRACE_VLM_WEB_BASE_URL") ??
      "about:blank",
    storageStatePath: readOptionalPath("VISUAL_TRACE_STORAGE_STATE_PATH") ?? null,
    chromiumExecutablePath:
      readOptionalPath("VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH") ?? null,
    robotBrowserUserDataDir:
      readOptionalPath("VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR") ?? null,
    legacyChromiumUserDataDir:
      readOptionalPath("VISUAL_TRACE_CHROMIUM_USER_DATA_DIR") ?? null,
    chromiumUserDataDir: this.visualTraceBrowserUserDataDir(),
    browserActor:
      readOptionalString("VISUAL_TRACE_BROWSER_ACTOR") ?? "robot-sova-agent",
    requireRobotBrowserProfile: readBoolean(
      "VISUAL_TRACE_REQUIRE_ROBOT_BROWSER_PROFILE",
      true,
    ),
    robotBrowserProfileMarkerRequired: readBoolean(
      "VISUAL_TRACE_ROBOT_BROWSER_PROFILE_MARKER_REQUIRED",
      true,
    ),
    allowLegacyBrowserProfile: readBoolean(
      "VISUAL_TRACE_ALLOW_LEGACY_BROWSER_PROFILE",
      false,
    ),
    robotBrowserHealthcheckEnabled: readBoolean(
      "VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_ENABLED",
      true,
    ),
    robotBrowserHealthcheckUrl:
      readOptionalString("VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_URL") ??
      this.sovaWebAppBaseUrl,
    robotBrowserLoginUrlPatterns: csvOrDefault(
      "VISUAL_TRACE_ROBOT_BROWSER_LOGIN_URL_PATTERNS",
      [
        "login",
        "/auth",
      ],
    ),
    robotBrowserSessionExpiredIsFatal: readBoolean(
      "VISUAL_TRACE_ROBOT_BROWSER_SESSION_EXPIRED_IS_FATAL",
      false,
    ),
    robotBrowserPrepareTimeoutMs: readPositiveInteger(
      "VISUAL_TRACE_ROBOT_BROWSER_PREPARE_TIMEOUT_MS",
      300_000,
    ),
    chromiumHeadless: readBoolean("VISUAL_TRACE_CHROMIUM_HEADLESS", true),
    authHeadersEnabled: readBoolean("VISUAL_TRACE_AUTH_HEADERS_ENABLED", false),
    keepRealPageOnAgentEvents: readBoolean(
      "VISUAL_TRACE_KEEP_REAL_PAGE_ON_AGENT_EVENTS",
      true,
    ),
    minPageDwellMs: readPositiveInteger("VISUAL_TRACE_MIN_PAGE_DWELL_MS", 3_500),
    agentMicroDwellMs: readPositiveInteger("VISUAL_TRACE_AGENT_MICRO_DWELL_MS", 260),
    agentSceneDwellMs: readPositiveInteger("VISUAL_TRACE_AGENT_SCENE_DWELL_MS", 950),
    navigationPulseIntervalMs: readPositiveInteger(
      "VISUAL_TRACE_NAVIGATION_PULSE_INTERVAL_MS",
      750,
    ),
    navigationSettleSoftMs: readPositiveInteger(
      "VISUAL_TRACE_NAVIGATION_SETTLE_SOFT_MS",
      900,
    ),
    renderSettleMs: readPositiveInteger("VISUAL_TRACE_RENDER_SETTLE_MS", 1_200),
    waitForNetworkIdle: readBoolean("VISUAL_TRACE_WAIT_FOR_NETWORK_IDLE", true),
    smoothScrollMs: readPositiveInteger("VISUAL_TRACE_SMOOTH_SCROLL_MS", 700),
    cursorMoveMs: readPositiveInteger("VISUAL_TRACE_CURSOR_MOVE_MS", 900),
    highlightHoldMs: readPositiveInteger("VISUAL_TRACE_HIGHLIGHT_HOLD_MS", 1_200),
    commentsTabSelectors: csvOrDefault("VISUAL_TRACE_COMMENTS_TAB_SELECTORS", [
      'text="Комментарии"',
      "role=tab[name=/Коммент/i]",
      '[data-test*="comment-tab"]',
    ]),
    commentItemSelectors: csvOrDefault("VISUAL_TRACE_COMMENT_ITEM_SELECTORS", [
      '[data-test*="comment-item"]',
      '[class*="Comment__comment"]',
      'article[id^="comment"]',
    ]),
    attachmentsTabSelectors: csvOrDefault("VISUAL_TRACE_ATTACHMENTS_TAB_SELECTORS", [
      'text="Вложения"',
      "role=tab[name=/Влож/i]",
      '[data-test*="attachment-tab"]',
      '[data-test*="attachments-tab"]',
    ]),
    historyTabSelectors: csvOrDefault("VISUAL_TRACE_HISTORY_TAB_SELECTORS", [
      'text="История"',
      "role=tab[name=/Истор/i]",
      '[data-test*="history-tab"]',
      '[data-test*="changelog-tab"]',
    ]),
    historyItemSelectors: csvOrDefault("VISUAL_TRACE_HISTORY_ITEM_SELECTORS", [
      '[data-test*="history-item"]',
      '[data-test*="changelog-item"]',
      '[class*="History"] li',
      '[class*="Changelog"] li',
      'article[id*="history"]',
    ]),
  } as const;
  readonly progressStream = {
    pollIntervalMs: readPositiveInteger("ANALYSIS_SSE_POLL_INTERVAL_MS", 350),
  } as const;
  readonly remoteRuns = {
    serviceToken: readOptionalString("SOVA_REMOTE_RUN_TOKEN") ?? null,
  } as const;

  public constructor() {
    this.assertProductionSecurity();
  }

  private assertProductionSecurity(): void {
    if (!this.runtime.production) {
      return;
    }

    if (!this.workspace.token) {
      throw new ConfigurationError("SOVA_ACCESS_TOKEN is required in production");
    }

    if (!this.security.rateLimitEnabled) {
      throw new ConfigurationError(
        "SOVA_RATE_LIMIT_ENABLED must not be disabled in production",
      );
    }

    if (!this.security.metricsToken) {
      throw new ConfigurationError(
        "SOVA_INTERNAL_METRICS_TOKEN is required in production",
      );
    }

    for (const origin of this.corsAllowedOrigins) {
      if (origin === "*") {
        throw new ConfigurationError(
          "CORS_ALLOW_ORIGINS must not contain * in production",
        );
      }

      try {
        const hostname = new URL(origin).hostname.toLowerCase();
        if (
          hostname === "localhost" ||
          hostname === "127.0.0.1" ||
          hostname === "::1" ||
          hostname.endsWith(".localhost")
        ) {
          throw new ConfigurationError(
            "CORS_ALLOW_ORIGINS must not contain loopback origins in production",
          );
        }
      } catch (error) {
        if (error instanceof ConfigurationError) {
          throw error;
        }

        throw new ConfigurationError(
          "CORS_ALLOW_ORIGINS must contain valid origins in production",
        );
      }
    }
  }

  private readMcpTransport(
    envName: string,
    fallback: AppConfig["agentMcpTools"]["tracker"]["transport"],
  ): AppConfig["agentMcpTools"]["tracker"]["transport"] {
    const value = readOptionalString(envName);
    if (!value) return fallback;
    if (
      value === "internal_boundary" ||
      value === "stdio" ||
      value === "streamable_http"
    ) {
      return value;
    }

    throw new ConfigurationError(
      `${envName} must be one of internal_boundary, stdio, streamable_http`,
    );
  }

  private futureMcpToolConfig(
    prefix: "FIGMA" | "MIRO" | "DEVTOOLS" | "VLM",
    defaultServerName: string,
  ): AppConfig["agentMcpTools"]["figma"] {
    const mutableOperationsEnabled = readBoolean(
      `${prefix}_MCP_MUTABLE_OPERATIONS_ENABLED`,
      false,
    );

    return {
      enabled: readBoolean(`${prefix}_MCP_AGENT_TOOL_ENABLED`, false),
      serverName: readOptionalString(`${prefix}_MCP_SERVER_NAME`) ??
        defaultServerName,
      transport: this.readMcpTransport(
        `${prefix}_MCP_TRANSPORT`,
        "streamable_http",
      ),
      url: readOptionalString(`${prefix}_MCP_URL`) ?? null,
      command: readOptionalPath(`${prefix}_MCP_COMMAND`) ?? null,
      args: splitCsvWithHomePaths(readOptionalString(`${prefix}_MCP_ARGS`)),
      readonlyMode: !mutableOperationsEnabled,
      mutableOperationsEnabled,
    };
  }

  private visualTraceBrowserUserDataDir(): string | null {
    const robotProfile = readOptionalPath("VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR");
    if (robotProfile) {
      return robotProfile;
    }

    if (readBoolean("VISUAL_TRACE_ALLOW_LEGACY_BROWSER_PROFILE", false)) {
      return readOptionalPath("VISUAL_TRACE_CHROMIUM_USER_DATA_DIR") ?? null;
    }

    return null;
  }
}
