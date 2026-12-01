import { Module } from "@nestjs/common";
import { TmsKnowledgeReaderService } from "./services/tms-knowledge-reader/tms-knowledge-reader.service";
import { TmsPublicationService } from "./services/tms-publication/tms-publication.service";
import { TmsReadinessService } from "./services/tms-readiness/tms-readiness.service";

@Module({
  providers: [TmsReadinessService, TmsPublicationService, TmsKnowledgeReaderService],
  exports: [TmsReadinessService, TmsPublicationService, TmsKnowledgeReaderService],
})
export class TmsBoundaryModule {}
