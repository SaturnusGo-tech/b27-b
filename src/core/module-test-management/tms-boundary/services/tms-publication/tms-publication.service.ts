import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type { TestCasesArtifact } from "../../../../module-ai/analysis/types/test-cases/test-cases.types";
import type { AnalysisMode } from "../../../../module-ai/sessions/types/analysis-mode/analysis-mode";
import type { TmsPublicationReceipt } from "../../types/tms-publication/tms-publication.types";
import { WorkspaceExportsService } from "../../../../../sub-modules/workspace/workspace-exports.service";

@Injectable()
export class TmsPublicationService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly exports: WorkspaceExportsService,
  ) {}

  shouldAutoPublish(mode: AnalysisMode): boolean {
    return (
      this.config.tms.publicationEnabled &&
      mode !== "requirements_review"
    );
  }

  async publishGenerated(input: Readonly<{
    sessionId: string;
    scopeId: string;
    rootKey: string;
    artifact: TestCasesArtifact | null;
  }>): Promise<TmsPublicationReceipt> {
    const cases = input.artifact?.cases ?? [];
    const base = {
      requested: this.config.tms.publicationEnabled, projectId: this.config.tms.projectId,
      workspace: null, planPublication: null, publishedAt: new Date().toISOString(),
      createdCount: 0, createdTestCaseIds: [], externalBatchId: null, testCasesPath: `/api/workspace/sessions/${encodeURIComponent(input.sessionId)}/exports`,
      errorCode: null, safeMessage: null,
    } as const;
    if (!base.requested || cases.length === 0) return { ...base, status: "skipped" };
    try {
      const owner = await this.exports.owner(input.sessionId);
      const row = await this.exports.save(owner, "test_cases", `${input.sessionId}:${input.scopeId}`, input.rootKey, {
        sessionId: input.sessionId, scopeId: input.scopeId, sourceIssueKey: input.rootKey, cases,
      });
      return {
        ...base, status: "created", externalBatchId: row.id, testCasesPath: `/api/workspace/exports/${row.id}`,
        createdCount: cases.length, createdTestCaseIds: cases.map(item => item.id),
      };
    } catch {
      return { ...base, status: "failed", errorCode: "WORKSPACE_EXPORT_FAILED", safeMessage: "Could not save the test case export" };
    }
  }
}
