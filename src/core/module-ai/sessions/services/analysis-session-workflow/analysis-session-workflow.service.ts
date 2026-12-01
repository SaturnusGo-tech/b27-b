import { Injectable } from "@nestjs/common";

import type { AnalysisPipelineDraft } from "../../types/analysis-pipeline-draft/analysis-pipeline-draft.types";
import type {
  AnalysisSessionRecord,
  AnalysisSessionWorkflowResponse,
} from "../../types/analysis-session/analysis-session.types";
import { AnalysisSessionStatus } from "../../types/analysis-session-status/analysis-session-status";
import type { AnalysisWikiDocumentationDto } from "../../dto/create-analysis-session/create-analysis-session.dto";
import { AnalysisPipelineDraftService } from "../analysis-pipeline-draft/analysis-pipeline-draft.service";

@Injectable()
export class AnalysisSessionWorkflowService {
  private readonly cache = new Map<string, Promise<AnalysisPipelineDraft>>();

  public constructor(
    private readonly pipelineDrafts: AnalysisPipelineDraftService,
  ) {}

  async attach(
    session: AnalysisSessionRecord,
  ): Promise<AnalysisSessionWorkflowResponse> {
    return {
      ...this.toClientSession(session),
      workflow: await this.workflow(session),
    };
  }

  async attachAll(
    sessions: readonly AnalysisSessionRecord[],
  ): Promise<readonly AnalysisSessionWorkflowResponse[]> {
    return Promise.all(sessions.map((session) => this.attach(session)));
  }

  private workflow(session: AnalysisSessionRecord): Promise<AnalysisPipelineDraft> {
    const cached = this.cache.get(session.sessionId);
    if (cached) return cached;

    const created = this.pipelineDrafts
      .preview({
        pipelineId: this.pipelineId(session.sessionId),
        trackerReferences: [...session.request.trackerReferences],
        documentationBindings: [...session.request.documentationBindings],
        mode: session.request.mode,
        modelSelection: session.request.modelSelection,
        language: session.request.language,
        templateCode: session.request.template.code,
        populateTrackerTask: session.request.populateTrackerTask,
        publishTestCasesToTms: session.request.publishTestCasesToTms,
        wikiDocumentation: this.wikiDocumentation(session.request.wikiDocumentation),
      })
      .catch((error) => {
        this.cache.delete(session.sessionId);
        throw error;
      });

    this.cache.set(session.sessionId, created);
    return created;
  }


  private toClientSession(session: AnalysisSessionRecord): AnalysisSessionRecord {
    if (
      session.status !== AnalysisSessionStatus.CompletedWithWarnings ||
      !session.result
    ) {
      return session;
    }

    return {
      ...session,
      status: AnalysisSessionStatus.Completed,
    };
  }

  private wikiDocumentation(
    input: AnalysisSessionRecord["request"]["wikiDocumentation"],
  ): AnalysisWikiDocumentationDto {
    return {
      writeConsent: input.writeConsent,
      mode: input.mode,
      ...(input.targetRootSlug ? { targetRootSlug: input.targetRootSlug } : {}),
      ...(input.parentPageSlug ? { parentPageSlug: input.parentPageSlug } : {}),
      ...(input.pageSlug ? { pageSlug: input.pageSlug } : {}),
      ...(input.title ? { title: input.title } : {}),
    };
  }

  private pipelineId(sessionId: string): string {
    let hash = 0;

    for (const char of sessionId.replace(/-/g, "")) {
      hash = (hash * 31 + char.charCodeAt(0)) % 10000;
    }

    return `SOVA-AGENT-${String(hash).padStart(4, "0")}`;
  }
}
