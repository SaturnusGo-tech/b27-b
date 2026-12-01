// src/shared/config/types/app-config/app-config.types.ts

export type AgentMcpToolServerConfig = Readonly<{
  enabled: boolean;
  serverName: string;
  transport: "internal_boundary" | "stdio" | "streamable_http";
  url: string | null;
  command: string | null;
  args: readonly string[];
  readonlyMode: boolean;
  mutableOperationsEnabled: boolean;
}>;

export type TmsKnowledgeSourceConfig = Readonly<{
  label: string;
  projectId: string;
  workspace: string | null;
  webUrl: string;
  testCasesPath: string;
}>;

export type AppConfig = Readonly<{
  runtime: Readonly<{
    nodeEnv: string;
    production: boolean;
  }>;
  port: number;
  corsAllowedOrigins: readonly string[];
  security: Readonly<{
    requestBodyLimit: string;
    rateLimitEnabled: boolean;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
    trustProxyHops: number;
    metricsToken: string | null;
    cspEnabled: boolean;
    hstsEnabled: boolean;
    hstsMaxAgeSeconds: number;
  }>;
  postgres: Readonly<{
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    ssl: boolean;
    sslRejectUnauthorized: boolean;
    poolSize: number;
    connectionTimeoutMs: number;
    idleTimeoutMs: number;
  }>;
  workspace: Readonly<{ userId: string; name: string; token: string | null; catalogPath: string | null }>;
  openRouterApiKey: string;
  ai: Readonly<{
    provider: "internal" | "external" | "internal_coder";
    token: string;
    baseUrl: string;
    authScheme: "oauth" | "bearer";
    externalModelId: string;
    externalSovereignModelIds: readonly string[];
    externalReviewModelIds: readonly string[];
    externalTestCasesModelIds: readonly string[];
    externalQaSummaryModelIds: readonly string[];
    externalBusinessDocumentationModelIds: readonly string[];
    externalFinalReviewModelIds: readonly string[];
    externalAcceptanceEnabled: boolean;
    externalAcceptanceRequired: boolean;
    externalAcceptanceModelId: string;
    externalAcceptanceModelIds: readonly string[];
    externalAcceptanceMaxPromptChars: number;
    externalAcceptanceSkipOversizedPrompt: boolean;
    internalModelId: string;
    internalCoderModelId: string;
    internalSovereignModelId: string;
    internalReviewModelId: string;
    internalTestCasesModelId: string;
    internalFallbackModelId: string;
    internalSovereignModelIds: readonly string[];
    internalReviewModelIds: readonly string[];
    internalTestCasesModelIds: readonly string[];
    transportRetryAttempts: number;
    transportRetryBaseDelayMs: number;
    orchestration: Readonly<{
      enabled: boolean;
      maxParallelChunks: number;
      maxParallelChunksPerModel: number;
      finalReviewEnabled: boolean;
      requireHealthyPrimaryModels: boolean;
    }>;
    largeEpic: Readonly<{
      enabled: boolean;
      sourceThreshold: number;
      globalConcurrency: number;
      perModelConcurrency: number;
      disableParallelArtifactStreams: boolean;
      enableCheckpoints: boolean;
      resumeFailedChunks: boolean;
      testCasesAfterReview: boolean;
      docsAfterTestCases: boolean;
      artifactCooldownMs: number;
      maxChunkAttempts: number;
      disableFallbackOnRateLimit: boolean;
      pauseOnProviderQuotaExhaustion: boolean;
      quotaResumeMaxAttempts: number;
    }>;
    providerReadiness: Readonly<{
      enabled: boolean;
      endpointPath: string;
      timeoutMs: number;
      freshnessMs: number;
      retryDelayMs: number;
      maxWaitMs: number;
      waitMaxDelayMs: number;
    }>;
    backpressure: Readonly<{
      enabled: boolean;
      rateLimitCooldownMs: number;
      quotaExhaustedCooldownMs: number;
      transportFailureCooldownMs: number;
    }>;
  }>;
  aiDiagnostics: Readonly<{
    enabled: boolean;
    onStartupEnabled: boolean;
    providerScope: "internal" | "external" | "all";
    concurrency: number;
    intervalMs: number;
    timeoutMs: number;
    runtimeTtlMs: number;
    maxProblems: number;
    models: readonly string[];
  }>;
  sovaWebAppBaseUrl: string;
  sovaApiPublicBaseUrl: string | null;
  trackerApiBaseUrl: string;
  analysisLimits: Readonly<{
    maxTrackerReferences: number;
    maxTraversalDepth: number;
    maxTasksPerSession: number;
    maxRelatedTasksPerNode: number;
    maxPromotedLinkedTasks: number;
    maxPromotedLinkedTasksPerNode: number;
    linkedTaskPromotionMinScore: number;
    maxSourceContextChars: number;
  }>;
  trackerLimits: Readonly<{
    requestTimeoutMs: number;
    maxCommentsPerIssue: number;
    maxCommentChars: number;
    maxDescriptionChars: number;
    maxHistoryEventsPerIssue: number;
    maxHistorySignalsPerIssue: number;
    maxHistoryValueChars: number;
    maxProjectIssuesPerReference: number;
    maxProjectCommentsPerReference: number;
  }>;
  documentLimits: Readonly<{
    requestTimeoutMs: number;
    maxRedirects: number;
    maxBytes: number;
    maxTextChars: number;
    allowHttpUrls: boolean;
    fetchMaxAttempts: number;
    fetchRetryBaseDelayMs: number;
    linkFollowEnabled: boolean;
    linkFollowMaxPerScope: number;
    linkFollowMaxCandidatesPerSource: number;
    linkFollowMinScore: number;
    linkFollowCommentMinScore: number;
  }>;
  wiki: Readonly<{
    writeEnabled: boolean;
    allowedRootSlugs: readonly string[];
    summaryPreview: Readonly<{
      enabled: boolean;
      rootSlug: string;
    }>;
  }>;
  tms: Readonly<{
    publicationEnabled: boolean;
    projectId: string;
    maxCasesPerPublication: number;
    knowledge: Readonly<{
      enabled: boolean;
      sources: readonly TmsKnowledgeSourceConfig[];
      maxCasesPerSource: number;
      maxFiltersPerSource: number;
      maxMatches: number;
      minScore: number;
      allowUnfilteredFallback: boolean;
      debugLogsEnabled: boolean;
    }>;
  }>;
  agentMcpTools: Readonly<{
    enabled: boolean;
    manifestPath: string | null;
    manifestRequired: boolean;
    tracker: AgentMcpToolServerConfig;
    wiki: AgentMcpToolServerConfig;
    tms: AgentMcpToolServerConfig;
    figma: AgentMcpToolServerConfig;
    miro: AgentMcpToolServerConfig;
    devtools: AgentMcpToolServerConfig;
    vlm: AgentMcpToolServerConfig;
  }>;
  vlm: Readonly<{
    enabled: boolean;
    model: string;
    requestTimeoutMs: number;
    maxImagesPerScope: number;
    maxImagesPerRequest: number;
    maxImageBytes: number;
    maxTotalRequestBytes: number;
    allowHttpImageUrls: boolean;
    debugLogsEnabled: boolean;
    localAssetDir: string;
    objectStorage: Readonly<{
      enabled: boolean;
      endpoint: string;
      bucket: string | null;
      prefix: string;
      authMode: "static_keys" | "iam_bearer";
      accessKeyId: string | null;
      secretAccessKey: string | null;
      region: string;
      iamToken: string | null;
      publicBaseUrl: string | null;
      required: boolean;
      uploadFallbackEnabled: boolean;
    }>;
  }>;
  openAiLimits: Readonly<{
    requestTimeoutMs: number;
    externalReasoningRequestTimeoutMs: number;
    internalReasoningRequestTimeoutMs: number;
    maxOutputTokens: number;
  }>;
  requirementsReview: Readonly<{
    chunkingEnabled: boolean;
    chunkMinSourceCount: number;
    chunkMaxSources: number;
    chunkMaxSourceContextChars: number;
    qaFocusLlmEnabled: boolean;
    qaFocusLlmMaxPromptChars: number;
    findingBudget: Readonly<{
      maxFindings: number;
      maxFindingsPerChunk: number;
    }>;
  }>;
  testCases: Readonly<{
    chunkingEnabled: boolean;
    chunkMinSourceCount: number;
    chunkMaxSources: number;
    chunkMaxSourceContextChars: number;
    chunkMaxEvidenceSegments: number;
    losslessEvidenceChunkingEnabled: boolean;
    generationBudget: Readonly<{
      minCount: number;
      targetCount: number;
      maxCount: number;
      maxCasesPerChunk: number;
      maxGenerationChunks: number;
    }>;
  }>;
  analysisExecution: Readonly<{
    workerEnabled: boolean;
    pollIntervalMs: number;
    heartbeatIntervalMs: number;
    leaseMs: number;
    maxAttempts: number;
    retryBaseDelayMs: number;
    staleRecoveryBatchSize: number;
    concurrency: number;
  }>;
  analysisAgent: Readonly<{
    enabled: boolean;
    maxSteps: number;
    reasoningRuntimeEnabled: boolean;
    reasoningMaxDecisionsPerScope: number;
    reasoningDecisionTimeoutMs: number;
    visibleReasoningDecisionTimeoutMs: number;
    browserActionsEnabled: boolean;
    browserWalkthroughMaxTasks: number;
    browserWalkthroughMaxCommentsPerTask: number;
    browserWalkthroughMaxHistoryItemsPerTask: number;
    browserWalkthroughMaxDocuments: number;
    safeClicksEnabled: boolean;
  }>;
  visualTrace: Readonly<{
    enabled: boolean;
    pollIntervalMs: number;
    replayFrameMs: number;
    liveFrameMs: number;
    replayBatchSize: number;
    navigationTimeoutMs: number;
    screenshotTimeoutMs: number;
    viewportWidth: number;
    viewportHeight: number;
    deviceScaleFactor: number;
    streamFps: number;
    streamJpegQuality: number;
    streamMaxWidth: number;
    streamMaxHeight: number;
    streamWsMaxBufferedBytes: number;
    streamTokenTtlMs: number;
    streamIdleCloseMs: number;
    inPageOverlayEnabled: boolean;
    liveAgentOverlayEnabled: boolean;
    screenshotFallbackEnabled: boolean;
    trackerWebBaseUrl: string;
    wikiWebBaseUrl: string;
    tmsWebBaseUrl: string;
    figmaWebBaseUrl: string;
    miroWebBaseUrl: string;
    vlmWebBaseUrl: string;
    storageStatePath: string | null;
    chromiumExecutablePath: string | null;
    chromiumUserDataDir: string | null;
    robotBrowserUserDataDir: string | null;
    legacyChromiumUserDataDir: string | null;
    browserActor: string;
    requireRobotBrowserProfile: boolean;
    robotBrowserProfileMarkerRequired: boolean;
    allowLegacyBrowserProfile: boolean;
    robotBrowserHealthcheckEnabled: boolean;
    robotBrowserHealthcheckUrl: string;
    robotBrowserLoginUrlPatterns: readonly string[];
    robotBrowserSessionExpiredIsFatal: boolean;
    robotBrowserPrepareTimeoutMs: number;
    chromiumHeadless: boolean;
    authHeadersEnabled: boolean;
    keepRealPageOnAgentEvents: boolean;
    minPageDwellMs: number;
    agentMicroDwellMs: number;
    agentSceneDwellMs: number;
    navigationPulseIntervalMs: number;
    navigationSettleSoftMs: number;
    renderSettleMs: number;
    waitForNetworkIdle: boolean;
    smoothScrollMs: number;
    cursorMoveMs: number;
    highlightHoldMs: number;
    commentsTabSelectors: readonly string[];
    commentItemSelectors: readonly string[];
    attachmentsTabSelectors: readonly string[];
    historyTabSelectors: readonly string[];
    historyItemSelectors: readonly string[];
  }>;
  progressStream: Readonly<{ pollIntervalMs: number }>;
  remoteRuns: Readonly<{
    serviceToken: string | null;
  }>;
}>;
