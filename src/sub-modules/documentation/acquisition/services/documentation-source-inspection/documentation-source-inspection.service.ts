import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type {
  DocumentationSourceInspection,
  DocumentationSourcesInspectionResponse,
} from "../../types/documentation/documentation.types";
import { DocumentationSourceClassifierService } from "../documentation-source-classifier/documentation-source-classifier.service";
import { DocumentationUrlPolicyService } from "../documentation-url-policy/documentation-url-policy.service";

@Injectable()
export class DocumentationSourceInspectionService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly policy: DocumentationUrlPolicyService,
    private readonly classifier: DocumentationSourceClassifierService,
  ) {}

  async inspectAll(
    documentationUrls: readonly string[],
  ): Promise<DocumentationSourcesInspectionResponse> {
    const sources: DocumentationSourceInspection[] = [];

    for (const rawUrl of documentationUrls) {
      const documentationUrl = rawUrl.trim();

      await this.policy.assertSafe(documentationUrl, {
        allowHttp: this.config.documentLimits.allowHttpUrls,
      });

      sources.push({
        documentationUrl,
        sourceKind: this.classifier.classify(documentationUrl),
      });
    }

    return { sources };
  }
}
