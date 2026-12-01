import { Module } from "@nestjs/common";

import { AppConfigModule } from "../../../shared/config/app-config.module";
import { TmsBoundaryModule } from "../../module-test-management/tms-boundary/tms-boundary.module";
import { AnalysisContextModule } from "../context/analysis-context.module";
import { AiDiagnosticsModule } from "../diagnostics/ai-diagnostics.module";
import { AiChatCompletionAttemptService } from "./services/ai-chat-completion-attempt/ai-chat-completion-attempt.service";
import { AiChatCompletionFailureService } from "./services/ai-chat-completion-failure/ai-chat-completion-failure.service";
import { AiChunkOrchestratorService } from "./services/ai-chunk-orchestrator/ai-chunk-orchestrator.service";
import { AiChatCompletionRequestBuilderService } from "./services/ai-chat-completion-request-builder/ai-chat-completion-request-builder.service";
import { AiChatCompletionsClient } from "./services/ai-chat-completions/ai-chat-completions.client";
import { AiCompletionOutputParserService } from "./services/ai-completion-output-parser/ai-completion-output-parser.service";
import { AiExternalAcceptanceService } from "./services/ai-external-acceptance/ai-external-acceptance.service";
import { AiCompletionTargetResolverService } from "./services/ai-completion-target-resolver/ai-completion-target-resolver.service";
import { AiModelSelectionService } from "./services/ai-model-selection/ai-model-selection.service";
import { AiModelPoolService } from "./services/ai-model-pool/ai-model-pool.service";
import { AiOutboundPromptAnonymizerService } from "./services/ai-outbound-prompt-anonymizer/ai-outbound-prompt-anonymizer.service";
import { RequirementsEvidenceLinkBuilderService } from "./services/requirements-evidence-link-builder/requirements-evidence-link-builder.service";
import { RequirementsEvidenceResolverService } from "./services/requirements-evidence-resolver/requirements-evidence-resolver.service";
import { RequirementsReviewGeneratorService } from "./services/requirements-review-generator/requirements-review-generator.service";
import { RequirementsReviewQaFocusGeneratorService } from "./services/requirements-review-qa-focus-generator/requirements-review-qa-focus-generator.service";
import { RequirementsReviewItemIdentityService } from "./services/requirements-review-item-identity/requirements-review-item-identity.service";
import { ReviewAnalyticsFocusService } from "./services/review-analytics-focus/review-analytics-focus.service";
import { RequirementsReviewPreflightGuard } from "./services/requirements-review-generator/preflight/requirements-review-preflight.guard";
import { RequirementsReviewMergeService } from "./services/requirements-review-merge/requirements-review-merge.service";
import { RequirementsReviewSemanticValidatorService } from "./services/requirements-review-semantic-validator/requirements-review-semantic-validator.service";
import { RequirementsReviewSignalFilterService } from "./services/requirements-review-signal-filter/requirements-review-signal-filter.service";
import { TestCasesGeneratorService } from "./services/test-cases-generator/test-cases-generator.service";
import { TestCasesAcceptanceService } from "./services/test-cases-generator/acceptance/test-cases-acceptance.service";
import { TestCasesChunkedGenerationService } from "./services/test-cases-generator/chunked/test-cases-chunked-generation.service";
import { TestCasesContextChunkerService } from "./services/test-cases-generator/chunking/test-cases-context-chunker.service";
import { TestCasesEvidenceChunkerService } from "./services/test-cases-generator/chunking/evidence/test-cases-evidence-chunker.service";
import { TestCasesChunkTextDecoratorService } from "./services/test-cases-generator/chunking/text/test-cases-chunk-text-decorator.service";
import { TestCasesReviewSlicerService } from "./services/test-cases-generator/review/test-cases-review-slicer.service";
import { TestCasesTmsKnowledgeService } from "./services/test-cases-generator/tms-knowledge/test-cases-tms-knowledge.service";
import { TestCasesGroundingBriefService } from "./services/test-cases-generator/grounding/test-cases-grounding-brief.service";
import { TestCasesGenerationBudgetService } from "./services/test-cases-generator/budget/test-cases-generation-budget.service";
import { TestCasesCoveragePlanService } from "./services/test-cases-generator/coverage-plan/test-cases-coverage-plan.service";
import { TestCasesMergeService } from "./services/test-cases-merge/test-cases-merge.service";
import { TestCaseProductTitleNormalizerService } from "./services/test-case-product-title-normalizer/test-case-product-title-normalizer.service";
import { TestCasesSemanticValidatorService } from "./services/test-cases-semantic-validator/test-cases-semantic-validator.service";

@Module({
  imports: [
    AppConfigModule,
    AnalysisContextModule,
    AiDiagnosticsModule,
    TmsBoundaryModule,
  ],
  providers: [
    AiChatCompletionAttemptService,
    AiChatCompletionFailureService,
    AiChunkOrchestratorService,
    AiChatCompletionRequestBuilderService,
    AiChatCompletionsClient,
    AiCompletionOutputParserService,
    AiCompletionTargetResolverService,
    AiExternalAcceptanceService,
    AiModelSelectionService,
    AiModelPoolService,
    AiOutboundPromptAnonymizerService,
    RequirementsEvidenceLinkBuilderService,
    RequirementsEvidenceResolverService,
    RequirementsReviewGeneratorService,
    RequirementsReviewQaFocusGeneratorService,
    RequirementsReviewItemIdentityService,
    ReviewAnalyticsFocusService,
    RequirementsReviewPreflightGuard,
    RequirementsReviewMergeService,
    RequirementsReviewSemanticValidatorService,
    RequirementsReviewSignalFilterService,
    TestCaseProductTitleNormalizerService,
    TestCasesAcceptanceService,
    TestCasesChunkedGenerationService,
    TestCasesChunkTextDecoratorService,
    TestCasesContextChunkerService,
    TestCasesEvidenceChunkerService,
    TestCasesGenerationBudgetService,
    TestCasesCoveragePlanService,
    TestCasesGeneratorService,
    TestCasesGroundingBriefService,
    TestCasesMergeService,
    TestCasesReviewSlicerService,
    TestCasesSemanticValidatorService,
    TestCasesTmsKnowledgeService,
  ],
  exports: [
    AiChatCompletionsClient,
    AiModelSelectionService,
    AiModelPoolService,
    RequirementsReviewGeneratorService,
    RequirementsReviewQaFocusGeneratorService,
    RequirementsReviewItemIdentityService,
    ReviewAnalyticsFocusService,
    TestCasesGeneratorService,
  ],
})
export class AiAnalysisModule {}
