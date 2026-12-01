import { Module } from "@nestjs/common";

import { RuntimeDiagnosticsModule } from "../../diagnostics/runtime-diagnostics/runtime-diagnostics.module";
import { ProgressEventsRepository } from "./repositories/progress-events/progress-events.repository";
import { ProgressEventFactoryService } from "./services/progress-event-factory/progress-event-factory.service";
import { ProgressEventDraftBuilderService } from "./services/progress-event-draft-builder/progress-event-draft-builder.service";
import { ProgressScopeEventFactoryService } from "./services/progress-scope-event-factory/progress-scope-event-factory.service";
import { ProgressSessionEventFactoryService } from "./services/progress-session-event-factory/progress-session-event-factory.service";
import { ProgressDocumentationSourceEventFactoryService } from "./services/progress-documentation-source-event-factory/progress-documentation-source-event-factory.service";
import { ProgressExecutionDiagnosticEventFactoryService } from "./services/progress-execution-diagnostic-event-factory/progress-execution-diagnostic-event-factory.service";
import { ProgressSourceEventFactoryService } from "./services/progress-source-event-factory/progress-source-event-factory.service";
import { ProgressTrackerSourceEventFactoryService } from "./services/progress-tracker-source-event-factory/progress-tracker-source-event-factory.service";
import { ProgressPublisherService } from "./services/progress-publisher/progress-publisher.service";
import { ProgressStreamService } from "./services/progress-stream/progress-stream.service";

@Module({
  imports: [RuntimeDiagnosticsModule],
  providers: [
    ProgressEventsRepository,
    ProgressEventDraftBuilderService,
    ProgressSessionEventFactoryService,
    ProgressScopeEventFactoryService,
    ProgressTrackerSourceEventFactoryService,
    ProgressDocumentationSourceEventFactoryService,
    ProgressExecutionDiagnosticEventFactoryService,
    ProgressSourceEventFactoryService,
    ProgressEventFactoryService,
    ProgressPublisherService,
    ProgressStreamService,
  ],
  exports: [
    ProgressEventDraftBuilderService,
    ProgressSessionEventFactoryService,
    ProgressScopeEventFactoryService,
    ProgressTrackerSourceEventFactoryService,
    ProgressDocumentationSourceEventFactoryService,
    ProgressExecutionDiagnosticEventFactoryService,
    ProgressSourceEventFactoryService,
    ProgressEventFactoryService,
    ProgressPublisherService,
    ProgressStreamService,
    ProgressEventsRepository,
  ],
})
export class ProgressEventsModule {}
