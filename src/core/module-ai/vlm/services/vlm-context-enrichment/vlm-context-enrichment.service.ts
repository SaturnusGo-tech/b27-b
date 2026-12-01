import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import { SourceContextFormatterService } from "../../../context/services/source-context-formatter/source-context-formatter.service";
import type { SourceContext } from "../../../context/types/source-context/model/source-context.types";
import type { SourceEvidenceSegment } from "../../../context/types/source-evidence/model/source-evidence.types";
import type { AnalysisScopePlan } from "../../../sessions/types/analysis-scope/analysis-scope.types";
import { VlmApiClientService } from "../vlm-api-client/vlm-api-client.service";
import { VlmProgressEventsService } from "../vlm-progress-events/vlm-progress-events.service";
import { VlmVisualAssetStoreService } from "../vlm-visual-asset-store/vlm-visual-asset-store.service";
import { VlmVisualEvidenceService } from "../vlm-visual-evidence/vlm-visual-evidence.service";
import { VlmVisualSourceCandidateService } from "../vlm-visual-source-candidate/vlm-visual-source-candidate.service";

export type VlmVisualPreview = Readonly<{
  url: string;
  name: string;
  taskKey: string;
  sourceType: string;
  contextLabel: string | null;
}>;

@Injectable()
export class VlmContextEnrichmentService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly candidates: VlmVisualSourceCandidateService,
    private readonly assets: VlmVisualAssetStoreService,
    private readonly client: VlmApiClientService,
    private readonly evidence: VlmVisualEvidenceService,
    private readonly progress: VlmProgressEventsService,
    private readonly formatter: SourceContextFormatterService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async enrich(input: Readonly<{
    sessionId: string;
    plan: AnalysisScopePlan;
    context: SourceContext;
    language: "ru" | "en";
  }>): Promise<Readonly<{ context: SourceContext; visualEvidenceCount: number; warningsCount: number; visualPreviews: readonly VlmVisualPreview[] }>> {
    if (!this.config.vlm.enabled) {
      this.logger.info("VLM visual context enrichment skipped", {
        module: "core/module-ai/vlm",
        operation: "vlm_context_enrichment",
        sessionId: input.sessionId,
        scopeId: input.plan.scopeId,
        rootKey: input.plan.root.key,
        code: "VLM_DISABLED",
      });
      return { context: input.context, visualEvidenceCount: 0, warningsCount: 0, visualPreviews: [] };
    }

    const candidates = this.candidates.collect(input.context.trackerTasks);
    this.logger.info("VLM visual source candidates resolved", {
      module: "core/module-ai/vlm",
      operation: "vlm_visual_source_candidates",
      sessionId: input.sessionId,
      scopeId: input.plan.scopeId,
      rootKey: input.plan.root.key,
      candidatesCount: candidates.length,
      trackerTasksCount: input.context.trackerTasks.length,
      attachmentsCount: input.context.trackerTasks.reduce(
        (sum, task) => sum + task.attachments.length,
        0,
      ),
      commentsCount: input.context.trackerTasks.reduce(
        (sum, task) => sum + task.comments.length,
        0,
      ),
      maxImagesPerScope: this.config.vlm.maxImagesPerScope,
      candidateSamples: candidates.slice(0, 8).map((candidate) => ({
        sourceId: candidate.sourceId,
        taskKey: candidate.taskKey,
        sourceType: candidate.sourceType,
        name: candidate.name,
        contentType: candidate.contentType,
      })),
    });
    if (candidates.length === 0) {
      await this.progress.analysisCompleted(
        input.sessionId,
        input.plan.root.key,
        0,
      );
      return { context: input.context, visualEvidenceCount: 0, warningsCount: 0, visualPreviews: [] };
    }

    await this.progress.visualSourcesDetected(
      input.sessionId,
      input.plan.root.key,
      candidates.length,
    );

    const segments: SourceEvidenceSegment[] = [];
    const visualPreviews: VlmVisualPreview[] = [];
    let warningsCount = 0;

    for (const candidate of candidates) {
      try {
        await this.progress.visualSourceReading(input.sessionId, candidate);
        const asset = await this.assets.fetchAndStore(input.sessionId, candidate);
        const preview: VlmVisualPreview = {
          url: this.assets.visualPreviewUrl(asset),
          name: asset.source.name,
          taskKey: asset.source.taskKey,
          sourceType: asset.source.sourceType,
          contextLabel: asset.source.contextLabel,
        };
        visualPreviews.push(preview);
        const result = await this.client.generate({
          sessionId: input.sessionId,
          scopeId: input.plan.scopeId,
          rootKey: input.plan.root.key,
          language: input.language,
          assets: [asset],
        });

        if (!result.ok) {
          warningsCount += 1;
          await this.progress.visualSourceDegraded(input.sessionId, asset, result);
          continue;
        }

        segments.push(this.evidence.build(asset, result));
        await this.progress.visualSourceObserved(input.sessionId, asset, result);
      } catch (error) {
        warningsCount += 1;
        this.logCandidateFailure(input.sessionId, input.plan, candidate.name, error);
      }
    }

    const context = this.appendVisualEvidence(input.context, segments, warningsCount);
    await this.progress.analysisCompleted(
      input.sessionId,
      input.plan.root.key,
      segments.length,
    );

    return { context, visualEvidenceCount: segments.length, warningsCount, visualPreviews };
  }

  private appendVisualEvidence(
    context: SourceContext,
    segments: readonly SourceEvidenceSegment[],
    warningsCount: number,
  ): SourceContext {
    if (segments.length === 0 && warningsCount === 0) return context;

    const evidenceSegments = [...context.evidenceSegments, ...segments];
    const formatted = this.formatter.format({
      documentationBindings: context.documentationBindings,
      scopeReferences: context.trackerScopeReferences,
      trackerTasks: context.trackerTasks,
      evidenceSegments,
      maxChars: this.config.analysisLimits.maxSourceContextChars,
    });

    return {
      ...context,
      evidenceSegments,
      sourceIndex: {
        ...context.sourceIndex,
        usedSourceIds: [
          ...new Set([
            ...context.sourceIndex.usedSourceIds,
            ...segments.map((segment) => segment.sourceId),
          ]),
        ],
      },
      warnings: [
        ...context.warnings,
        ...(warningsCount > 0
          ? [{
              code: "VLM_VISUAL_SOURCE_DEGRADED",
              message: `Не все визуальные источники удалось обработать через VLM (${warningsCount})`,
            }]
          : []),
      ],
      aiContextText: formatted.text,
      assembledAt: new Date().toISOString(),
    };
  }

  private logCandidateFailure(
    sessionId: string,
    plan: AnalysisScopePlan,
    sourceName: string,
    error: unknown,
  ): void {
    this.logger.warn("VLM visual source analysis failed", {
      module: "core/module-ai/vlm",
      operation: "vlm_visual_source_analysis",
      sessionId,
      scopeId: plan.scopeId,
      rootKey: plan.root.key,
      sourceName,
      code: error instanceof Error ? error.message : "VLM_VISUAL_SOURCE_FAILED",
    });
  }

}
