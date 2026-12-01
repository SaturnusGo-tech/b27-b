import { Module } from "@nestjs/common";

import { TrackerReferenceNormalizerService } from "./services/tracker-reference-normalizer/tracker-reference-normalizer.service";

@Module({
  providers: [TrackerReferenceNormalizerService],
  exports: [TrackerReferenceNormalizerService],
})
export class SourceReferencesModule {}
