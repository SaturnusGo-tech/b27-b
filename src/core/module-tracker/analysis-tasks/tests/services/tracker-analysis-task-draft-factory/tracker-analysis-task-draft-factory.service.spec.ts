import type { AppConfigService } from "../../../../../../shared/config/services/app-config/app-config.service";
import type { AnalysisScopeResultArtifact } from "../../../../../module-ai/analysis/types/analysis-result/analysis-result.types";
import type { AnalysisAgentMetadataService } from "../../../../../module-ai/agent/services/analysis-agent-metadata/analysis-agent-metadata.service";
import { AnalysisMode } from "../../../../../module-ai/sessions/types/analysis-mode/analysis-mode";
import type { AnalysisScopePlan } from "../../../../../module-ai/sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisSessionRecord } from "../../../../../module-ai/sessions/types/analysis-session/analysis-session.types";
import { AnalysisSessionStatus } from "../../../../../module-ai/sessions/types/analysis-session-status/analysis-session-status";
import { AnalysisStage } from "../../../../../module-ai/sessions/types/analysis-stage/analysis-stage";
import type { TmsPublicationReceipt } from "../../../../../module-test-management/tms-boundary/types/tms-publication/tms-publication.types";
import { TrackerAnalysisTaskDraftFactoryService } from "../../../services/tracker-analysis-task-draft-factory/tracker-analysis-task-draft-factory.service";

describe("Tracker analysis task draft factory", () => {
  it("adds a TMS test plan link to the reusable SOVA task description", () => {
    const factory = createFactory();

    const description = factory.createRunningDescription(
      createSession(),
      createPlan(),
      { tmsPublication: createTmsPublication() },
    );

    expect(description).toContain(
      "- TMS test plan: [202](https://workspace.example.org/tms/projects/demo/testplans/202)",
    );
    expect(description).toContain("- TMS suite: `101`");
    expect(description).toContain("- TMS run: `303`");
  });

  it("keeps the TMS test plan link after the completed SOVA task refresh", () => {
    const description = createFactory().createCompletedDescription(
      createSession(),
      createCompletedScope(),
    );

    expect(description).toContain(
      "- TMS test plan: [202](https://workspace.example.org/tms/projects/demo/testplans/202)",
    );
    expect(description).toContain("- TMS suite: `101`");
    expect(description).toContain("- TMS run: `303`");
  });

});

function createFactory(): TrackerAnalysisTaskDraftFactoryService {
  return new TrackerAnalysisTaskDraftFactoryService(
    {
      sovaWebAppBaseUrl: "http://localhost:5001",
    } as AppConfigService,
    fakeAgentMetadata(),
  );
}

function createSession(): AnalysisSessionRecord {
  return {
    sessionId: "11111111-1111-4111-8111-111111111111",
    mode: AnalysisMode.TestCasesOnly,
    status: AnalysisSessionStatus.Running,
    stage: AnalysisStage.TestCasesGeneration,
    revision: 1,
    idempotencyKey: null,
    request: {
      trackerReferences: [{ reference: "SOVAQA-1", includeChildTasks: true }],
      documentationBindings: [],
      mode: AnalysisMode.TestCasesOnly,
      modelSelection: { mode: "internal", modelId: "internal:auto" },
      language: "ru",
      template: { code: "test_coverage_design", version: "1.0.0" },
      populateTrackerTask: true,
      publishTestCasesToTms: true,
      wikiDocumentation: {
        writeConsent: false,
        mode: "draft_only",
        targetRootSlug: null,
        parentPageSlug: null,
        pageSlug: null,
        title: null,
      },
      idempotencyKey: null,
    },
    sourceContext: null,
    result: null,
    warnings: [],
    error: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    completedAt: null,
  };
}

function createPlan(): AnalysisScopePlan {
  return {
    scopeId: "scope:SOVAQA-1",
    scopeIndex: 1,
    scopesTotal: 1,
    root: {
      input: "SOVAQA-1",
      key: "SOVAQA-1",
      canonicalId: "tracker:SOVAQA-1",
      includeChildTasks: true,
      browserUrlBase: "https://issues.example.org",
      kind: "issue",
      id: "SOVAQA-1",
      browserUrl: "https://issues.example.org/SOVAQA-1",
    },
    documentationBindings: [],
  };
}

function createCompletedScope(): AnalysisScopeResultArtifact {
  return {
    scopeId: "scope:SOVAQA-1",
    scopeIndex: 1,
    scopesTotal: 1,
    trackerKey: "SOVAQA-1",
    trackerReference: "SOVAQA-1",
    trackerTitle: "Source task",
    documentationCount: 0,
    sourceIndex: {
      primarySourceIds: ["tracker:SOVAQA-1"],
      usedSourceIds: ["tracker:SOVAQA-1"],
    },
    requirementsReview: null,
    testCases: null,
    documentation: null,
    tmsPublication: createTmsPublication(),
    aiOutboundAuditTrail: [],
    generatedAt: "2026-07-01T00:02:00.000Z",
  };
}

function createTmsPublication(): TmsPublicationReceipt {
  return {
    status: "created",
    requested: true,
    projectId: "demo",
    workspace: "demo",
    testCasesPath: "tms/projects/demo/testcases",
    externalBatchId: "tms:demo:1",
    createdCount: 1,
    createdTestCaseIds: ["123"],
    planPublication: {
      status: "created",
      requested: true,
      testSuiteId: "101",
      testPlanId: "202",
      testPlanUrl: "https://workspace.example.org/tms/projects/demo/testplans/202",
      iterationId: "303",
      linkedTrackerTasksCount: 0,
      executionStatus: "created",
      suiteTitle: "SOVA: SOVAQA-1",
      planTitle: "SOVA: SOVAQA-1",
      suiteExpression: 'id: "123"',
      errorCode: null,
      safeMessage: null,
      completedAt: "2026-07-01T00:01:00.000Z",
    },
    errorCode: null,
    safeMessage: null,
    publishedAt: "2026-07-01T00:01:00.000Z",
  };
}

function fakeAgentMetadata(): AnalysisAgentMetadataService {
  return {
    build: () => ({
      enabled: true,
      executionMode: "internal",
      label: "Агент Sova: внутренние модели",
      models: [],
    }),
  } as unknown as AnalysisAgentMetadataService;
}
