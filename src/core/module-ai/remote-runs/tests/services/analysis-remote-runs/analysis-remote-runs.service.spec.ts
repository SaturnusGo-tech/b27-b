import { AnalysisRemoteRunAuthService } from "../../../services/analysis-remote-run-auth/analysis-remote-run-auth.service";
import { AnalysisRemoteRunCatalogService } from "../../../services/analysis-remote-run-catalog/analysis-remote-run-catalog.service";
import { AnalysisRemoteRunCreateService } from "../../../services/analysis-remote-run-create/analysis-remote-run-create.service";
import { AnalysisMode } from "../../../../sessions/types/analysis-mode/analysis-mode";
import { AnalysisStage } from "../../../../sessions/types/analysis-stage/analysis-stage";
import { AnalysisSessionStatus } from "../../../../sessions/types/analysis-session-status/analysis-session-status";
import type { AnalysisSessionCreateService } from "../../../../sessions/services/analysis-session-create/analysis-session-create.service";
import type {
  AnalysisSessionRecord,
  CreateAnalysisSessionInput,
} from "../../../../sessions/types/analysis-session/analysis-session.types";
import type { CreateAnalysisSessionDto } from "../../../../sessions/dto/create-analysis-session/create-analysis-session.dto";
import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import { AuthenticationError } from "../../../../../../shared/errors/exceptions/authentication/authentication.error";
import { DomainValidationError } from "../../../../../../shared/errors/exceptions/validation/validation.error";

describe("analysis remote runs", () => {
  it("resolves the shift-left scenario to requirements completeness review", () => {
    const scenario = new AnalysisRemoteRunCatalogService().get(
      "sova_ai_pay_attention_run_shift_left",
    );

    expect(scenario).toMatchObject({
      mode: AnalysisMode.RequirementsReview,
      templateCode: "requirements_completeness_review",
      populateTrackerTask: true,
      includeChildTasks: true,
      language: "ru",
    });
  });

  it("rejects an unknown remote scenario", () => {
    expect(() => new AnalysisRemoteRunCatalogService().get("unknown")).toThrow(
      DomainValidationError,
    );
  });

  it("requires a configured service token", () => {
    const auth = new AnalysisRemoteRunAuthService({
      remoteRuns: { serviceToken: null },
    } as AppConfigService);

    expect(() => auth.assertAuthorized({})).toThrow(AuthenticationError);
  });

  it("accepts bearer service authentication without exposing the token", () => {
    const auth = new AnalysisRemoteRunAuthService({
      remoteRuns: { serviceToken: "expected-token" },
    } as AppConfigService);

    expect(() =>
      auth.assertAuthorized({ authorization: "Bearer expected-token" }),
    ).not.toThrow();

    try {
      auth.assertAuthorized({ authorization: "Bearer raw-secret-token" });
      throw new Error("Expected invalid token to be rejected");
    } catch (error) {
      expect(error).toBeInstanceOf(AuthenticationError);
      expect(JSON.stringify(error)).not.toContain("raw-secret-token");
    }
  });

  it("creates a normal analysis session through the existing session flow", async () => {
    const { service, sessions } = createRemoteRunService();

    const response = await service.create(
      {
        scenarioId: "sova_ai_pay_attention_run_shift_left",
        trackerReference: "DOMYQA-550",
      },
      "tracker-automation",
    );

    expect(sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: AnalysisMode.RequirementsReview,
        templateCode: "requirements_completeness_review",
        populateTrackerTask: true,
        trackerReferences: [
          {
            reference: "DOMYQA-550",
            includeChildTasks: true,
          },
        ],
      }),
      "tracker-automation",
    );
    expect(response).toMatchObject({
      accepted: true,
      scenarioId: "sova_ai_pay_attention_run_shift_left",
      triggerTag: "sova_ai_pay_attention_run_shift_left",
      trackerReference: "DOMYQA-550",
      sessionId: "session-1",
      templateCode: "requirements_completeness_review",
      populateTrackerTask: true,
      webUrl: "https://sova.example/analysis/session-1",
    });
  });

  it("allows only catalog-approved overrides", async () => {
    const { service } = createRemoteRunService();

    await expect(
      service.create(
        {
          scenarioId: "sova_ai_pay_attention_run_shift_left",
          trackerReference: "DOMYQA-550",
          overrides: {
            templateCode: "standard_product_review",
          },
        },
        "tracker-automation",
      ),
    ).rejects.toThrow(DomainValidationError);
  });

  it("passes valid model overrides to the existing model validation boundary", async () => {
    const { service, sessions } = createRemoteRunService();

    await service.create(
      {
        scenarioId: "sova_ai_pay_attention_run_audit",
        trackerReference: "DOMYQA-550",
        overrides: {
          modelSelection: {
            mode: "external",
            modelId: "gpt-5.5",
          },
        },
      },
      "tracker-automation",
    );

    expect(sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        modelSelection: {
          mode: "external",
          modelId: "gpt-5.5",
        },
      }),
      "tracker-automation",
    );
  });

  it("passes explicit Wiki documentation consent through the existing session flow", async () => {
    const { service, sessions } = createRemoteRunService();

    await service.create(
      {
        scenarioId: "sova_ai_pay_attention_run_shift_left",
        trackerReference: "DOMYQA-550",
        overrides: {
          wikiDocumentation: {
            writeConsent: true,
            mode: "create_page",
            targetRootSlug: "users/sova/docs",
            pageSlug: "users/sova/docs/domyqa-550",
            title: "DOMYQA-550",
          },
        },
      },
      "tracker-automation",
    );

    expect(sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        wikiDocumentation: {
          writeConsent: true,
          mode: "create_page",
          targetRootSlug: "users/sova/docs",
          pageSlug: "users/sova/docs/domyqa-550",
          title: "DOMYQA-550",
        },
      }),
      "tracker-automation",
    );
  });

  it("does not swallow model validation errors from the existing session flow", async () => {
    const { service, sessions } = createRemoteRunService();
    sessions.create.mockRejectedValueOnce(
      new DomainValidationError(
        "AI_MODEL_SELECTION_UNAVAILABLE",
        "Selected AI model is disabled or unavailable",
      ),
    );

    await expect(
      service.create(
        {
          scenarioId: "sova_ai_pay_attention_run_audit",
          trackerReference: "DOMYQA-550",
          overrides: {
            modelSelection: {
              mode: "external",
              modelId: "unknown-model",
            },
          },
        },
        "tracker-automation",
      ),
    ).rejects.toThrow(DomainValidationError);
  });

  it("creates a stable idempotency key for repeated automation delivery", async () => {
    const { service, sessions } = createRemoteRunService();

    await service.create(
      {
        scenarioId: "sova_ai_pay_attention_run_test_cases",
        trackerReference: "DOMYQA-550",
      },
      "tracker-automation",
    );
    await service.create(
      {
        scenarioId: "sova_ai_pay_attention_run_test_cases",
        trackerReference: "DOMYQA-550",
      },
      "tracker-automation",
    );

    const first = sessions.create.mock.calls[0]?.[0].idempotencyKey;
    const second = sessions.create.mock.calls[1]?.[0].idempotencyKey;
    expect(first).toBe(second);
    expect(first).toContain("remote:sova_ai_pay_attention_run_test_cases:");
  });
});

function createRemoteRunService(): {
  service: AnalysisRemoteRunCreateService;
  sessions: jest.Mocked<Pick<AnalysisSessionCreateService, "create">>;
} {
  const sessions = {
    create: jest.fn(async (dto: CreateAnalysisSessionDto, _userId: string) =>
      makeSessionRecord(dto),
    ),
  };
  const service = new AnalysisRemoteRunCreateService(
    new AnalysisRemoteRunCatalogService(),
    sessions as unknown as AnalysisSessionCreateService,
    {
      sovaWebAppBaseUrl: "https://sova.example",
    } as AppConfigService,
  );

  return { service, sessions };
}

function makeSessionRecord(dto: CreateAnalysisSessionDto): AnalysisSessionRecord {
  const request: CreateAnalysisSessionInput = {
    trackerReferences: dto.trackerReferences,
    documentationBindings: dto.documentationBindings ?? [],
    mode: dto.mode ?? AnalysisMode.RequirementsReview,
    modelSelection: {
      mode: dto.modelSelection?.mode ?? "external",
      modelId: dto.modelSelection?.modelId ?? "external:auto",
    },
    language: dto.language ?? "ru",
    template: {
      code: dto.templateCode ?? "standard_product_review",
      version: "1.0.0",
    },
    populateTrackerTask: dto.populateTrackerTask ?? false,
    publishTestCasesToTms: dto.publishTestCasesToTms ?? false,
    wikiDocumentation: {
      writeConsent: dto.wikiDocumentation?.writeConsent ?? false,
      mode: dto.wikiDocumentation?.mode ?? "draft_only",
      targetRootSlug: dto.wikiDocumentation?.targetRootSlug ?? null,
      parentPageSlug: dto.wikiDocumentation?.parentPageSlug ?? null,
      pageSlug: dto.wikiDocumentation?.pageSlug ?? null,
      title: dto.wikiDocumentation?.title ?? null,
    },
    idempotencyKey: dto.idempotencyKey ?? null,
  };

  return {
    sessionId: "session-1",
    mode: request.mode,
    status: AnalysisSessionStatus.Created,
    stage: AnalysisStage.SessionCreated,
    revision: 1,
    idempotencyKey: request.idempotencyKey,
    request,
    sourceContext: null,
    result: null,
    warnings: [],
    error: null,
    createdAt: "2026-06-04T00:00:00.000Z",
    updatedAt: "2026-06-04T00:00:00.000Z",
    completedAt: null,
  };
}
