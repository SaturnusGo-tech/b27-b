import { ANALYSIS_AGENT_TOOL_DESCRIPTORS } from "../../../constants/analysis-agent-tools/analysis-agent-tools.constants";
import { AnalysisAgentPlannerService } from "../../../services/analysis-agent-planner/analysis-agent-planner.service";
import { AnalysisAgentPolicyService } from "../../../services/analysis-agent-policy/analysis-agent-policy.service";
import { AnalysisAgentToolRegistryService } from "../../../services/analysis-agent-tool-registry/analysis-agent-tool-registry.service";
import type {
  AnalysisAgentGoal,
  AnalysisAgentPlanStep,
  AnalysisAgentToolDescriptor,
} from "../../../types/analysis-agent/analysis-agent.types";
import { AnalysisMode } from "../../../../sessions/types/analysis-mode/analysis-mode";
import { DomainValidationError } from "../../../../../../shared/errors/exceptions/validation/validation.error";

describe("analysis agent", () => {
  it("builds a multi-step read/generate/verify plan by default", () => {
    const plan = new AnalysisAgentPlannerService().createInitialPlan(
      makeGoal({ populateTrackerTask: false }),
    );

    expect(plan.steps.map((step) => step.toolName)).toEqual([
      "analysis_scope_context_acquisition",
      "analysis_artifact_generation",
      "analysis_documentation_draft_generation",
      "agent_readiness_verification",
    ]);
    expect(plan.steps.every((step) => step.safetyLevel !== "requires_confirmation"))
      .toBe(true);
  });

  it("inserts the browser walkthrough step after context acquisition only when browser actions are enabled", () => {
    const planner = new AnalysisAgentPlannerService();

    const withoutBrowser = planner.createInitialPlan(
      makeGoal({ browserActionsEnabled: false }),
    );
    expect(
      withoutBrowser.steps.map((step) => step.toolName),
    ).not.toContain("tracker_browser_walkthrough");

    const withBrowser = planner.createInitialPlan(
      makeGoal({ browserActionsEnabled: true }),
    );
    const toolNames = withBrowser.steps.map((step) => step.toolName);
    expect(toolNames).toEqual([
      "analysis_scope_context_acquisition",
      "tracker_browser_walkthrough",
      "analysis_artifact_generation",
      "analysis_documentation_draft_generation",
      "agent_readiness_verification",
    ]);
    expect(
      withBrowser.steps.find(
        (step) => step.toolName === "tracker_browser_walkthrough",
      ),
    ).toMatchObject({
      actionKind: "read",
      safetyLevel: "safe",
      required: false,
    });
  });

  it("adds the restricted Tracker publication step only when publication is enabled", () => {
    const plan = new AnalysisAgentPlannerService().createInitialPlan(
      makeGoal({ populateTrackerTask: true }),
    );

    expect(plan.steps.map((step) => step.toolName)).toContain(
      "tracker_mcp_result_task_publication",
    );
    expect(
      plan.steps.find(
        (step) => step.toolName === "tracker_mcp_result_task_publication",
      ),
    ).toMatchObject({
      actionKind: "write",
      safetyLevel: "restricted",
      required: false,
    });
  });

  it("adds the restricted TMS publication step only when sandbox publication is enabled", () => {
    const plan = new AnalysisAgentPlannerService().createInitialPlan(
      makeGoal({
        mode: AnalysisMode.TestCasesOnly,
        publishTestCasesToTms: true,
      }),
    );

    expect(plan.steps.map((step) => step.toolName)).toEqual([
      "analysis_scope_context_acquisition",
      "analysis_artifact_generation",
      "tms_mcp_test_cases_publication",
      "analysis_documentation_draft_generation",
      "agent_readiness_verification",
    ]);
    expect(
      plan.steps.find(
        (step) => step.toolName === "tms_mcp_test_cases_publication",
      ),
    ).toMatchObject({
      actionKind: "write",
      safetyLevel: "restricted",
      required: false,
    });
  });

  it("adds Wiki publication only when explicit Wiki write consent is enabled", () => {
    const plan = new AnalysisAgentPlannerService().createInitialPlan(
      makeGoal({
        wikiDocumentation: {
          writeConsent: true,
          mode: "create_page",
          targetRootSlug: "users/sova",
          parentPageSlug: null,
          pageSlug: "users/sova/DOMYQA-550",
          title: null,
        },
      }),
    );

    expect(plan.steps.map((step) => step.toolName)).toContain(
      "wiki_mcp_documentation_publication",
    );
  });

  it("blocks mutation tools when the goal does not allow external state changes", () => {
    const policy = new AnalysisAgentPolicyService();
    const registry = new AnalysisAgentToolRegistryService();
    const goal = makeGoal({ populateTrackerTask: false });
    const step = makeStep("tracker_mcp_result_task_publication");

    expect(() =>
      policy.assertStepAllowed(
        goal,
        step,
        registry.get("tracker_mcp_result_task_publication"),
      ),
    ).toThrow(DomainValidationError);
  });

  it("blocks TMS publication when the goal does not allow it", () => {
    const policy = new AnalysisAgentPolicyService();
    const registry = new AnalysisAgentToolRegistryService();
    const goal = makeGoal({ publishTestCasesToTms: false });
    const step = makeStep("tms_mcp_test_cases_publication");

    expect(() =>
      policy.assertStepAllowed(
        goal,
        step,
        registry.get("tms_mcp_test_cases_publication"),
      ),
    ).toThrow(DomainValidationError);
  });

  it("blocks tools that require explicit confirmation", () => {
    const policy = new AnalysisAgentPolicyService();
    const registry = new AnalysisAgentToolRegistryService();
    const goal = makeGoal({ populateTrackerTask: true });
    const step = makeStep("tracker_mcp_result_task_publication", {
      safetyLevel: "requires_confirmation",
    });
    const descriptor: AnalysisAgentToolDescriptor = {
      ...registry.get("tracker_mcp_result_task_publication"),
      safetyLevel: "requires_confirmation",
    };

    expect(() => policy.assertStepAllowed(goal, step, descriptor)).toThrow(
      DomainValidationError,
    );
  });

  it("enforces a bounded execution loop", () => {
    const policy = new AnalysisAgentPolicyService();

    expect(() =>
      policy.assertStepBudget(8, 8, makeGoal({ populateTrackerTask: true })),
    ).toThrow(DomainValidationError);
    expect(() =>
      policy.assertStepBudget(7, 8, makeGoal({ populateTrackerTask: true })),
    ).not.toThrow();
  });

  it("keeps the effective execution budget at least as large as the planned agent route", () => {
    const policy = new AnalysisAgentPolicyService();

    expect(policy.resolveStepBudget(9, 8)).toBe(9);
    expect(policy.resolveStepBudget(4, 8)).toBe(8);
  });
});

function makeGoal(
  overrides: Readonly<Partial<AnalysisAgentGoal>>,
): AnalysisAgentGoal {
  return {
    runId: "agent:session-1:scope-1",
    sessionId: "session-1",
    scopeId: "scope-1",
    scopeIndex: 1,
    rootKey: "DOMYQA-550",
    rootReference: "DOMYQA-550",
    mode: AnalysisMode.RequirementsReview,
    language: "ru",
    template: {
      code: "standard_product_review",
      version: "1.0.0",
      title: "Standard product review",
      description: "Test template",
      isDefault: true,
      isSelectable: true,
      supportedModes: [
        AnalysisMode.RequirementsReview,
        AnalysisMode.RequirementsReviewAndTestCases,
        AnalysisMode.TestCasesOnly,
      ],
      reviewInstructions: [],
      testCaseInstructions: [],
    },
    modelSelection: {
      mode: "internal",
      modelId: "internal:auto",
    },
    populateTrackerTask: false,
    publishTestCasesToTms: false,
    wikiDocumentation: {
      writeConsent: false,
      mode: "draft_only",
      targetRootSlug: null,
      parentPageSlug: null,
      pageSlug: null,
      title: null,
    },
    browserActionsEnabled: false,
    ...overrides,
  };
}

function makeStep(
  toolName: AnalysisAgentPlanStep["toolName"],
  overrides: Readonly<Partial<AnalysisAgentPlanStep>> = {},
): AnalysisAgentPlanStep {
  const descriptor = ANALYSIS_AGENT_TOOL_DESCRIPTORS.find(
    (tool) => tool.name === toolName,
  );
  if (!descriptor) {
    throw new Error(`Unknown test tool ${toolName}`);
  }

  return {
    stepId: `step:${toolName}`,
    order: 1,
    toolName,
    actionKind: descriptor.actionKind,
    safetyLevel: descriptor.safetyLevel,
    objective: "test step",
    required: true,
    ...overrides,
  };
}
