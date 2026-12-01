import { Injectable } from "@nestjs/common";
import { WorkspaceExportsService } from "../../../../../sub-modules/workspace/workspace-exports.service";
import type { AnalysisScopePlan } from "../../../../module-ai/sessions/types/analysis-scope/analysis-scope.types";
import type { AnalysisSessionRecord } from "../../../../module-ai/sessions/types/analysis-session/analysis-session.types";
import type { TmsPublicationReceipt } from "../../../../module-test-management/tms-boundary/types/tms-publication/tms-publication.types";
import { TrackerAnalysisTaskDraftFactoryService } from "../tracker-analysis-task-draft-factory/tracker-analysis-task-draft-factory.service";

@Injectable()
export class TrackerAnalysisTaskPublicationService {
  constructor(private readonly drafts: TrackerAnalysisTaskDraftFactoryService, private readonly exports: WorkspaceExportsService) {}

  async publishForPlans(session: AnalysisSessionRecord, plans: readonly AnalysisScopePlan[],
    options: { tmsPublication?: TmsPublicationReceipt | null } = {}): Promise<void> {
    if (!session.request.populateTrackerTask) return;
    for (const plan of plans) {
      if (plan.root.kind !== "issue") continue;
      const draft = this.drafts.create(session, plan, options);
      await this.exports.save(await this.exports.owner(session.sessionId), "issue", `${session.sessionId}:${plan.scopeId}`, draft.summary, {
        sessionId: session.sessionId, sourceIssueKey: plan.root.key, description: draft.description,
        testCasesPath: options.tmsPublication?.testCasesPath ?? null,
      });
    }
  }
}
