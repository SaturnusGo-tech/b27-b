import { Injectable } from "@nestjs/common";

import type {
  AnalysisSessionPreflightResult,
  AnalysisSessionPreflightScope,
} from "../../types/analysis-session-preflight/analysis-session-preflight.types";
import type { CreateAnalysisSessionDto } from "../../dto/create-analysis-session/create-analysis-session.dto";
import { AnalysisScopeRunsRepository } from "../../repositories/analysis-scope-runs/analysis-scope-runs.repository";
import { AnalysisScopeFingerprintService } from "../analysis-scope-fingerprint/analysis-scope-fingerprint.service";
import { AiProviderReadinessService } from "../../../diagnostics/services/ai-provider-readiness/ai-provider-readiness.service";
import { AnalysisScopePreparationService } from "../analysis-scope-preparation/analysis-scope-preparation.service";
import { AnalysisSessionRequestFactoryService } from "../analysis-session-request-factory/analysis-session-request-factory.service";
import { AnalysisSessionDisplayNameService } from "../analysis-session-display-name/analysis-session-display-name.service";

@Injectable()
export class AnalysisSessionPreflightService {
  public constructor(
    private readonly requests: AnalysisSessionRequestFactoryService,
    private readonly scopes: AnalysisScopePreparationService,
    private readonly fingerprints: AnalysisScopeFingerprintService,
    private readonly scopeRuns: AnalysisScopeRunsRepository,
    private readonly readiness: AiProviderReadinessService,
    private readonly displayNames: AnalysisSessionDisplayNameService,
  ) {}

  async inspect(dto: CreateAnalysisSessionDto): Promise<AnalysisSessionPreflightResult> {
    const input = this.requests.create(dto);
    const plans = this.scopes.prepare(input);
    const fingerprints = this.fingerprints.createAll(input, plans);
    const [collisionsByScopeId, runCountsByTrackerKey, aiProviderReadiness] = await Promise.all([
      this.scopeRuns.findPreflightCollisions(fingerprints),
      this.scopeRuns.countRunsByTrackerKeys(
        fingerprints.map((scope) => scope.trackerKey),
      ),
      this.readiness.inspectForSelection(input.modelSelection, {
        reason: "analysis_session_preflight",
      }),
    ]);
    const scopes = fingerprints.map<AnalysisSessionPreflightScope>((scope) => ({
      ...scope,
      previousRunsCount: runCountsByTrackerKey.get(scope.trackerKey) ?? 0,
      suggestedVersion: (runCountsByTrackerKey.get(scope.trackerKey) ?? 0) + 1,
      suggestedDisplayName: this.displayNames.fromRunCount(
        scope.trackerKey,
        runCountsByTrackerKey.get(scope.trackerKey) ?? 0,
      ),
      collisions: collisionsByScopeId.get(scope.scopeId) ?? [],
    }));
    const blockedScopeIds = scopes
      .filter((scope) => this.hasExactActiveDuplicate(scope))
      .map((scope) => scope.scopeId);
    const allowedScopeIds = scopes
      .filter((scope) => !blockedScopeIds.includes(scope.scopeId))
      .map((scope) => scope.scopeId);

    return {
      status: this.resolveStatus(scopes, blockedScopeIds),
      suggestedVersion: scopes[0]?.suggestedVersion ?? 1,
      suggestedDisplayName:
        scopes[0]?.suggestedDisplayName ??
        this.displayNames.fromRunCount(
          input.trackerReferences[0]?.reference ?? null,
          0,
        ),
      scopes,
      blockedScopeIds,
      allowedScopeIds,
      aiProviderReadiness,
    };
  }

  private resolveStatus(
    scopes: readonly AnalysisSessionPreflightScope[],
    blockedScopeIds: readonly string[],
  ): AnalysisSessionPreflightResult["status"] {
    if (blockedScopeIds.length > 0) return "blocked";
    if (scopes.some((scope) => scope.collisions.length > 0)) return "warning";
    return "ready";
  }

  private hasExactActiveDuplicate(scope: AnalysisSessionPreflightScope): boolean {
    return scope.collisions.some(
      (collision) => collision.type === "exact_active_duplicate",
    );
  }
}
