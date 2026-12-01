import { Injectable } from "@nestjs/common";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type {
  AnalysisAgentGoal,
  AnalysisAgentObservation,
  AnalysisAgentPlanStep,
  AnalysisAgentRunSummary,
  AnalysisAgentToolDescriptor,
} from "../../types/analysis-agent/analysis-agent.types";

@Injectable()
export class AnalysisAgentPolicyService {
  assertStepAllowed(
    goal: AnalysisAgentGoal,
    step: AnalysisAgentPlanStep,
    descriptor: AnalysisAgentToolDescriptor,
  ): void {
    if (descriptor.safetyLevel === "requires_confirmation") {
      throw new DomainValidationError(
        "ANALYSIS_AGENT_TOOL_REQUIRES_CONFIRMATION",
        "Analysis agent tool requires explicit confirmation and cannot run automatically",
        {
          toolName: descriptor.name,
          scopeId: goal.scopeId,
        },
      );
    }

    if (this.isTrackerPublicationTool(descriptor.name) && goal.populateTrackerTask !== true) {
      throw new DomainValidationError(
        "ANALYSIS_AGENT_MUTATION_NOT_ALLOWED",
        "Analysis agent cannot mutate Tracker because publication is disabled for the session",
        {
          toolName: descriptor.name,
          scopeId: goal.scopeId,
        },
      );
    }

    if (this.isTmsPublicationTool(descriptor.name) && goal.publishTestCasesToTms !== true) {
      throw new DomainValidationError(
        "ANALYSIS_AGENT_TMS_WRITE_NOT_ALLOWED",
        "Analysis agent cannot publish test cases to TMS because TMS publication is disabled for this goal",
        {
          toolName: descriptor.name,
          scopeId: goal.scopeId,
        },
      );
    }

    if (this.isWikiPublicationTool(descriptor.name)) {
      if (
        goal.wikiDocumentation.writeConsent !== true ||
        goal.wikiDocumentation.mode === "draft_only"
      ) {
        throw new DomainValidationError(
          "ANALYSIS_AGENT_WIKI_WRITE_NOT_ALLOWED",
          "Analysis agent cannot write Wiki documentation without explicit write consent and write mode",
          {
            toolName: descriptor.name,
            scopeId: goal.scopeId,
          },
        );
      }
    }

    if (step.safetyLevel !== descriptor.safetyLevel) {
      throw new DomainValidationError(
        "ANALYSIS_AGENT_TOOL_POLICY_MISMATCH",
        "Analysis agent step does not match the registered tool safety policy",
        {
          toolName: descriptor.name,
          scopeId: goal.scopeId,
        },
      );
    }
  }

  private isTrackerPublicationTool(name: AnalysisAgentToolDescriptor["name"]): boolean {
    return (
      name === "tracker_result_task_publication" ||
      name === "tracker_mcp_result_task_publication"
    );
  }

  private isTmsPublicationTool(name: AnalysisAgentToolDescriptor["name"]): boolean {
    return (
      name === "tms_test_cases_publication" ||
      name === "tms_mcp_test_cases_publication"
    );
  }

  private isWikiPublicationTool(name: AnalysisAgentToolDescriptor["name"]): boolean {
    return (
      name === "wiki_documentation_publication" ||
      name === "wiki_mcp_documentation_publication"
    );
  }

  assertStepBudget(
    stepsExecuted: number,
    maxSteps: number,
    goal: AnalysisAgentGoal,
  ): void {
    if (stepsExecuted < maxSteps) {
      return;
    }

    throw new DomainValidationError(
      "ANALYSIS_AGENT_MAX_STEPS_REACHED",
      "Analysis agent reached the configured step limit before completing the goal",
      {
        scopeId: goal.scopeId,
        maxSteps,
      },
    );
  }

  resolveStepBudget(plannedSteps: number, configuredMaxSteps: number): number {
    return Math.max(plannedSteps, configuredMaxSteps);
  }

  summarizeRun(params: Readonly<{
    runId: string;
    startedAt: string;
    stepsPlanned: number;
    observations: readonly AnalysisAgentObservation[];
    failed: boolean;
  }>): AnalysisAgentRunSummary {
    const terminal = params.observations.find(
      (observation) => observation.shouldContinue === false,
    );
    const failedObservations = params.observations.filter(
      (observation) => observation.status === "failed",
    );

    const stopReason =
      terminal?.stopReason ??
      (params.failed ? "tool_failed" : "goal_completed");

    return {
      runId: params.runId,
      status:
        stopReason === "goal_completed"
          ? "completed"
          : stopReason === "insufficient_context" ||
              stopReason === "blocked_by_policy"
            ? "blocked"
            : "failed",
      stopReason,
      stepsPlanned: params.stepsPlanned,
      stepsExecuted: params.observations.length,
      stepsCompleted: params.observations.filter(
        (observation) => observation.status === "completed",
      ).length,
      stepsFailed: failedObservations.length,
      startedAt: params.startedAt,
      completedAt: new Date().toISOString(),
    };
  }
}
