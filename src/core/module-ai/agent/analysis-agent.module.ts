import { Module } from "@nestjs/common";

import { AiAnalysisModule } from "../analysis/ai-analysis.module";
import { SovaAgentToolsModule } from "../agent-tools/sova-agent-tools.module";
import { AnalysisAgentMetadataService } from "./services/analysis-agent-metadata/analysis-agent-metadata.service";
import { AnalysisAgentPlannerService } from "./services/analysis-agent-planner/analysis-agent-planner.service";
import { AnalysisAgentPolicyService } from "./services/analysis-agent-policy/analysis-agent-policy.service";
import { AnalysisAgentDecisionFactory } from "./services/analysis-agent-reasoning-runtime/decisions/factory/analysis-agent-decision.factory";
import { AnalysisAgentDecisionTimeoutRunner } from "./services/analysis-agent-reasoning-runtime/decisions/timeout/analysis-agent-decision-timeout.runner";
import { AnalysisAgentReasoningMemoryStore } from "./services/analysis-agent-reasoning-runtime/memory/analysis-agent-reasoning-memory.store";
import { AnalysisAgentReasoningPromptBuilder } from "./services/analysis-agent-reasoning-runtime/prompts/analysis-agent-reasoning-prompt.builder";
import { AnalysisAgentReasoningRuntimeService } from "./services/analysis-agent-reasoning-runtime/analysis-agent-reasoning-runtime.service";
import { AnalysisAgentToolRegistryService } from "./services/analysis-agent-tool-registry/analysis-agent-tool-registry.service";

@Module({
  imports: [AiAnalysisModule, SovaAgentToolsModule],
  providers: [
    AnalysisAgentMetadataService,
    AnalysisAgentPlannerService,
    AnalysisAgentPolicyService,
    AnalysisAgentDecisionFactory,
    AnalysisAgentDecisionTimeoutRunner,
    AnalysisAgentReasoningMemoryStore,
    AnalysisAgentReasoningPromptBuilder,
    AnalysisAgentReasoningRuntimeService,
    AnalysisAgentToolRegistryService,
  ],
  exports: [
    AnalysisAgentMetadataService,
    AnalysisAgentPlannerService,
    AnalysisAgentPolicyService,
    AnalysisAgentReasoningRuntimeService,
    AnalysisAgentToolRegistryService,
  ],
})
export class AnalysisAgentModule {}
