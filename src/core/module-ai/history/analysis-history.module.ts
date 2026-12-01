import { Module } from "@nestjs/common";

import { PostgresPersistenceModule } from "../../../shared/persistence/postgres-persistence.module";
import { AnalysisAgentModule } from "../agent/analysis-agent.module";
import { AnalysisHistoryController } from "./controllers/analysis-history/analysis-history.controller";
import { AnalysisHistoryRepository } from "./repositories/analysis-history/analysis-history.repository";
import { AnalysisHistoryCursorService } from "./services/analysis-history-cursor/analysis-history-cursor.service";
import { AnalysisHistoryReadService } from "./services/analysis-history-read/analysis-history-read.service";
import { AnalysisHistoryRecordMapperService } from "./services/analysis-history-record-mapper/analysis-history-record-mapper.service";

@Module({
  imports: [AnalysisAgentModule, PostgresPersistenceModule],
  controllers: [AnalysisHistoryController],
  providers: [
    AnalysisHistoryRepository,
    AnalysisHistoryCursorService,
    AnalysisHistoryReadService,
    AnalysisHistoryRecordMapperService,
  ],
})
export class AnalysisHistoryModule {}
