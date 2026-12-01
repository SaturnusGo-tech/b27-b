import { Module } from "@nestjs/common";

import { SovaAgentToolManifestService } from "./services/sova-agent-tool-manifest/sova-agent-tool-manifest.service";

@Module({
  providers: [SovaAgentToolManifestService],
  exports: [SovaAgentToolManifestService],
})
export class SovaAgentToolsModule {}
