import { Module } from "@nestjs/common";

import { AnalysisContextModule } from "../context/analysis-context.module";
import { ProgressEventsModule } from "../../../sub-modules/progress/events/progress-events.module";
import { DocumentationAcquisitionModule } from "../../../sub-modules/documentation/acquisition/documentation-acquisition.module";
import { PostgresPersistenceModule } from "../../../shared/persistence/postgres-persistence.module";
import { VlmVisualAssetsController } from "./controllers/vlm-visual-assets/vlm-visual-assets.controller";
import { VlmApiClientService } from "./services/vlm-api-client/vlm-api-client.service";
import { VlmContextEnrichmentService } from "./services/vlm-context-enrichment/vlm-context-enrichment.service";
import { VlmProgressEventsService } from "./services/vlm-progress-events/vlm-progress-events.service";
import { VlmVisualAssetAccessService } from "./services/vlm-visual-asset-access/vlm-visual-asset-access.service";
import { VlmVisualAssetStoreService } from "./services/vlm-visual-asset-store/vlm-visual-asset-store.service";
import { VlmVisualEvidenceService } from "./services/vlm-visual-evidence/vlm-visual-evidence.service";
import { VlmVisualSourceCandidateService } from "./services/vlm-visual-source-candidate/vlm-visual-source-candidate.service";

@Module({
  imports: [
    AnalysisContextModule,
    DocumentationAcquisitionModule,
    PostgresPersistenceModule,
    ProgressEventsModule,
  ],
  controllers: [VlmVisualAssetsController],
  providers: [
    VlmApiClientService,
    VlmContextEnrichmentService,
    VlmProgressEventsService,
    VlmVisualAssetAccessService,
    VlmVisualAssetStoreService,
    VlmVisualEvidenceService,
    VlmVisualSourceCandidateService,
  ],
  exports: [VlmContextEnrichmentService, VlmVisualAssetStoreService],
})
export class VlmBoundaryModule {}
