import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import { AnalysisSessionCreateService } from "../../../sessions/services/analysis-session-create/analysis-session-create.service";
import type { CreateAnalysisSessionDto } from "../../../sessions/dto/create-analysis-session/create-analysis-session.dto";
import type { AnalysisModelSelectionDto } from "../../../sessions/dto/analysis-model-selection/analysis-model-selection.dto";
import type {
  AnalysisRemoteRunAllowedOverride,
  AnalysisRemoteRunResponse,
  AnalysisRemoteRunScenario,
} from "../../types/analysis-remote-run/analysis-remote-run.types";
import type {
  AnalysisRemoteRunOverridesDto,
  CreateAnalysisRemoteRunDto,
} from "../../dto/create-analysis-remote-run/create-analysis-remote-run.dto";
import { AnalysisRemoteRunCatalogService } from "../analysis-remote-run-catalog/analysis-remote-run-catalog.service";

const REMOTE_IDEMPOTENCY_PREFIX = "remote";
const MAX_ANALYSIS_IDEMPOTENCY_KEY_LENGTH = 128;

@Injectable()
export class AnalysisRemoteRunCreateService {
  public constructor(
    private readonly catalog: AnalysisRemoteRunCatalogService,
    private readonly sessions: AnalysisSessionCreateService,
    private readonly config: AppConfigService,
  ) {}

  async create(
    dto: CreateAnalysisRemoteRunDto,
    userId: string,
  ): Promise<AnalysisRemoteRunResponse> {
    const scenario = this.catalog.get(dto.scenarioId);
    this.assertAllowedOverrides(scenario, dto.overrides);

    const trackerReference = dto.trackerReference.trim();
    const session = await this.sessions.create(
      this.toCreateSessionDto(scenario, dto, trackerReference),
      userId,
    );

    return {
      accepted: true,
      scenarioId: scenario.id,
      triggerTag: scenario.triggerTag,
      trackerReference,
      sessionId: session.sessionId,
      status: session.status,
      stage: session.stage,
      idempotencyKey: session.idempotencyKey,
      mode: session.request.mode,
      templateCode: session.request.template.code,
      templateVersion: session.request.template.version,
      populateTrackerTask: session.request.populateTrackerTask,
      modelSelection: session.request.modelSelection,
      webUrl: this.createSessionWebUrl(session.sessionId),
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    };
  }

  private toCreateSessionDto(
    scenario: AnalysisRemoteRunScenario,
    dto: CreateAnalysisRemoteRunDto,
    trackerReference: string,
  ): CreateAnalysisSessionDto {
    return {
      trackerReferences: [
        {
          reference: trackerReference,
          includeChildTasks:
            dto.overrides?.includeChildTasks ?? scenario.includeChildTasks,
        },
      ],
      documentationBindings: [],
      mode: scenario.mode,
      language: dto.overrides?.language ?? scenario.language,
      templateCode: scenario.templateCode,
      populateTrackerTask: scenario.populateTrackerTask,
      modelSelection: this.resolveModelSelection(scenario, dto.overrides),
      wikiDocumentation: dto.overrides?.wikiDocumentation,
      idempotencyKey: this.createIdempotencyKey(
        scenario,
        trackerReference,
        dto.idempotencyKey,
      ),
    };
  }

  private resolveModelSelection(
    scenario: AnalysisRemoteRunScenario,
    overrides: AnalysisRemoteRunOverridesDto | undefined,
  ): AnalysisModelSelectionDto {
    return (overrides?.modelSelection ?? scenario.modelSelection) as AnalysisModelSelectionDto;
  }

  private assertAllowedOverrides(
    scenario: AnalysisRemoteRunScenario,
    overrides: AnalysisRemoteRunOverridesDto | undefined,
  ): void {
    if (!overrides) {
      return;
    }

    const allowed = new Set<AnalysisRemoteRunAllowedOverride>(
      scenario.allowedOverrides,
    );
    const provided = Object.entries(overrides)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key as keyof AnalysisRemoteRunOverridesDto);

    const forbidden = provided.find(
      (key) => !allowed.has(key as AnalysisRemoteRunAllowedOverride),
    );

    if (forbidden) {
      throw new DomainValidationError(
        "ANALYSIS_REMOTE_RUN_OVERRIDE_FORBIDDEN",
        "Remote analysis run override is not allowed for this scenario",
        { scenarioId: scenario.id, override: forbidden },
      );
    }
  }

  private createIdempotencyKey(
    scenario: AnalysisRemoteRunScenario,
    trackerReference: string,
    rawIdempotencyKey: string | undefined,
  ): string {
    const userPart = rawIdempotencyKey?.trim();
    const source = userPart || `${scenario.id}:${trackerReference}`;
    const fullKey = `${REMOTE_IDEMPOTENCY_PREFIX}:${scenario.id}:${source}`;

    if (fullKey.length <= MAX_ANALYSIS_IDEMPOTENCY_KEY_LENGTH) {
      return fullKey;
    }

    return [
      REMOTE_IDEMPOTENCY_PREFIX,
      scenario.id,
      this.sha256(source).slice(0, 40),
    ].join(":");
  }

  private createSessionWebUrl(sessionId: string): string {
    return `${this.config.sovaWebAppBaseUrl.replace(/\/+$/, "")}/analysis/${sessionId}`;
  }

  private sha256(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }
}
