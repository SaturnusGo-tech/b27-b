import { Module } from "@nestjs/common";

import { ObservabilityModule } from "../../shared/observability/observability.module";
import { AppConfigModule } from "../../shared/config/app-config.module";
import { WikiApiClientService } from "./services/wiki-api-client/wiki-api-client.service";
import { WikiDocumentationDesignService } from "./services/wiki-documentation-design/wiki-documentation-design.service";
import { WikiSlugPolicyService } from "./services/wiki-slug-policy/wiki-slug-policy.service";

@Module({
  imports: [AppConfigModule, ObservabilityModule],
  providers: [
    WikiApiClientService,
    WikiDocumentationDesignService,
    WikiSlugPolicyService,
  ],
  exports: [
    WikiApiClientService,
    WikiDocumentationDesignService,
    WikiSlugPolicyService,
  ],
})
export class WikiModule {}
