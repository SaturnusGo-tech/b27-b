import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type { AnalysisScopeContextSnapshot } from "../../../context/types/analysis-context-collection/analysis-context-collection.types";
import { AnalysisTemplateTopologyResolverService } from "../../../templates/services/analysis-template-topology-resolver/analysis-template-topology-resolver.service";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import { TrackerAnalysisTaskPublicationService } from "../../../../module-tracker/analysis-tasks/services/tracker-analysis-task-publication/tracker-analysis-task-publication.service";
import type {
  AnalysisScopeExecutionOptions,
  AnalysisScopeExecutionResult,
  AnalysisScopePlan,
} from "../../types/analysis-scope/analysis-scope.types";
import type { AnalysisSessionRecord } from "../../types/analysis-session/analysis-session.types";
import { AnalysisScopeAcquisitionService } from "../analysis-scope-acquisition/analysis-scope-acquisition.service";
import { AnalysisScopeAgentExecutorService } from "../analysis-scope-agent-executor/analysis-scope-agent-executor.service";
import { AnalysisScopeArtifactGenerationService } from "../analysis-scope-artifact-generation/analysis-scope-artifact-generation.service";
import { AnalysisReviewSummaryWikiService } from "../../../documentation/services/analysis-review-summary-wiki/analysis-review-summary-wiki.service";

@Injectable()
export class AnalysisScopeExecutorService {
  public constructor(
    private readonly acquisition: AnalysisScopeAcquisitionService,
    private readonly topologies: AnalysisTemplateTopologyResolverService,
    private readonly artifactGeneration: AnalysisScopeArtifactGenerationService,
    private readonly trackerAnalysisTasks: TrackerAnalysisTaskPublicationService,
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
    private readonly config: AppConfigService,
    private readonly agentExecutor: AnalysisScopeAgentExecutorService,
    private readonly reviewSummaryWiki: AnalysisReviewSummaryWikiService,
  ) {}

  async execute(
    session: AnalysisSessionRecord,
    options: AnalysisScopeExecutionOptions,
    plan: AnalysisScopePlan,
  ): Promise<AnalysisScopeExecutionResult> {
    const result = this.config.analysisAgent.enabled
      ? await this.agentExecutor.execute(session, options, plan)
      : await this.executeClassic(session, options, plan);

    return this.reviewSummaryWiki.publishForScope({
      sessionId: session.sessionId,
      result,
    });
  }

  private async executeClassic(
    session: AnalysisSessionRecord,
    options: AnalysisScopeExecutionOptions,
    plan: AnalysisScopePlan,
  ): Promise<AnalysisScopeExecutionResult> {
    const sessionId = session.sessionId;
    await this.publisher.publish(sessionId, this.events.analysisScopeStarted(plan));

    const acquisition = await this.acquisition.acquire(sessionId, plan);
    await this.trackerAnalysisTasks.publishForPlans(session, [plan]);

    const promptContext = {
      template: options.template,
      topology: this.topologies.resolve(plan, acquisition.context),
      language: options.language,
    } as const;

    const artifacts = await this.artifactGeneration.generate(
      sessionId,
      options.mode,
      options.modelSelection,
      plan,
      acquisition.context,
      promptContext,
    );

    const contextSnapshot: AnalysisScopeContextSnapshot = {
      scopeId: plan.scopeId,
      scopeIndex: plan.scopeIndex,
      scopesTotal: plan.scopesTotal,
      trackerKey: plan.root.key,
      trackerReference: plan.root.input,
      trackerTitle:
        acquisition.tracker.tasks.find((task) => task.key === plan.root.key)
          ?.title ?? null,
      documentationCount: acquisition.documentation.collected.length,
      context: acquisition.context,
    };

    await this.publisher.publish(sessionId, this.events.analysisScopeCompleted(plan));

    return {
      plan,
      tracker: acquisition.tracker,
      boundDocumentation: acquisition.documentation.collected,
      contextSnapshot,
      requirementsReview: artifacts.requirementsReview,
      testCases: artifacts.testCases,
      documentation: artifacts.documentation,
      tmsPublication: null,
      aiOutboundAuditTrail: artifacts.aiOutboundAuditTrail,
      generatedAt: new Date().toISOString(),
    };
  }
}
