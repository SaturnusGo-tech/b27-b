import { Module } from "@nestjs/common";

import { RuntimeDiagnosticCauseResolverService } from "./services/runtime-diagnostic-cause-resolver/runtime-diagnostic-cause-resolver.service";
import { RuntimeDiagnosticMarkdownService } from "./services/runtime-diagnostic-markdown/runtime-diagnostic-markdown.service";
import { RuntimeDiagnosticPayloadService } from "./services/runtime-diagnostic-payload/runtime-diagnostic-payload.service";

@Module({
  providers: [
    RuntimeDiagnosticCauseResolverService,
    RuntimeDiagnosticMarkdownService,
    RuntimeDiagnosticPayloadService,
  ],
  exports: [
    RuntimeDiagnosticCauseResolverService,
    RuntimeDiagnosticMarkdownService,
    RuntimeDiagnosticPayloadService,
  ],
})
export class RuntimeDiagnosticsModule {}
