import { Injectable } from "@nestjs/common";
import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type { TmsKnowledgeSourceConfig } from "../../../../../shared/config/types/app-config/app-config.types";
import { WorkspaceCatalogService } from "../../../../../sub-modules/workspace/workspace-catalog.service";
import type { TmsKnowledgeTestCase } from "../../types/tms-knowledge/tms-knowledge.types";

@Injectable()
export class TmsKnowledgeReaderService {
  constructor(private readonly catalog: WorkspaceCatalogService, private readonly config: AppConfigService) {}

  async readCases({source, filter}: {source: TmsKnowledgeSourceConfig; filter: string | null}): Promise<readonly TmsKnowledgeTestCase[]> {
    const term = filter?.toLowerCase();
    return this.catalog.testCases.filter(item => item.projectId === source.projectId &&
      (!term || [item.title, item.description, ...item.tags].join(" ").toLowerCase().includes(term)))
      .slice(0, this.config.tms.knowledge.maxCasesPerSource).map(item => ({ ...item, source }));
  }
}
