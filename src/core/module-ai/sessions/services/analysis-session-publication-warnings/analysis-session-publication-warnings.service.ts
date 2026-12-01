import { Injectable } from "@nestjs/common";

import type { AnalysisScopeResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import { TrackerAnalysisResultPublicationService } from "../../../../module-tracker/analysis-tasks/services/tracker-analysis-result-publication/tracker-analysis-result-publication.service";
import { ProgressEventFactoryService } from "../../../../../sub-modules/progress/events/services/progress-event-factory/progress-event-factory.service";
import { ProgressPublisherService } from "../../../../../sub-modules/progress/events/services/progress-publisher/progress-publisher.service";
import type {
  AnalysisSessionRecord,
  AnalysisWarning,
} from "../../types/analysis-session/analysis-session.types";

@Injectable()
export class AnalysisSessionPublicationWarningsService {
  public constructor(
    private readonly publication: TrackerAnalysisResultPublicationService,
    private readonly events: ProgressEventFactoryService,
    private readonly publisher: ProgressPublisherService,
  ) {}

  async publish(
    session: AnalysisSessionRecord,
    scopes: readonly AnalysisScopeResultArtifact[],
  ): Promise<readonly AnalysisWarning[]> {
    const warnings = await this.publication.publishCompleted(session, scopes);

    for (const warning of warnings) {
      await this.publisher.publish(
        session.sessionId,
        this.events.resultPublicationWarning(
          warning.code,
          warning.message,
          warning.sourceId,
        ),
      );
    }

    return warnings;
  }
}
