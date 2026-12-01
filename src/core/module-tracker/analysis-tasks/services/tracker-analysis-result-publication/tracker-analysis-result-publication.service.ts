import { Injectable } from "@nestjs/common";
import { WorkspaceExportsService } from "../../../../../sub-modules/workspace/workspace-exports.service";
import type { AnalysisScopeResultArtifact } from "../../../../module-ai/analysis/types/analysis-result/analysis-result.types";
import type { AnalysisScopePlan } from "../../../../module-ai/sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisFailure, AnalysisSessionRecord, AnalysisWarning } from "../../../../module-ai/sessions/types/analysis-session/analysis-session.types";
import { TrackerAnalysisResultCommentFactoryService } from "../tracker-analysis-result-comment-factory/tracker-analysis-result-comment-factory.service";
import { TrackerAnalysisTaskDraftFactoryService } from "../tracker-analysis-task-draft-factory/tracker-analysis-task-draft-factory.service";

@Injectable()
export class TrackerAnalysisResultPublicationService {
  constructor(private readonly exports: WorkspaceExportsService, private readonly comments: TrackerAnalysisResultCommentFactoryService,
    private readonly drafts: TrackerAnalysisTaskDraftFactoryService) {}

  async publishCompleted(session: AnalysisSessionRecord, scopes: readonly AnalysisScopeResultArtifact[]): Promise<readonly AnalysisWarning[]> {
    const warnings: AnalysisWarning[] = [];
    if (!session.request.populateTrackerTask) return warnings;
    for (const scope of scopes) {
      try {
        await this.exports.save(await this.exports.owner(session.sessionId), "issue", `${session.sessionId}:${scope.scopeId}`, scope.trackerKey, {
          sessionId: session.sessionId, sourceIssueKey: scope.trackerKey,
          description: this.drafts.createCompletedDescription(session, scope),
          comments: this.comments.createCompleted(session, scope),
        });
      } catch {
        warnings.push({ code: "WORKSPACE_TASK_EXPORT_FAILED", message: "Could not save the workspace task report", sourceId: `tracker:${scope.trackerKey}` });
      }
    }
    return warnings;
  }

  async publishFailed(session: AnalysisSessionRecord, plans: readonly AnalysisScopePlan[], failure: AnalysisFailure) {
    if (!session.request.populateTrackerTask) return;
    for (const plan of plans) {
      await this.exports.save(await this.exports.owner(session.sessionId), "issue", `${session.sessionId}:${plan.scopeId}`, plan.root.key, {
        sessionId: session.sessionId, sourceIssueKey: plan.root.key, comments: this.comments.createFailed(session, plan.root.key, failure),
      });
    }
  }
}
