import { Injectable } from "@nestjs/common";

import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type { BuildSourceEvidenceSegmentsInput } from "../../types/source-evidence/builder/source-evidence-builder.types";
import type { SourceEvidenceSegment } from "../../types/source-evidence/model/source-evidence.types";
import { SourceEvidenceDiagnosticsBase } from "./diagnostics/source-evidence-diagnostics.base";

@Injectable()
export class SourceEvidenceSegmentBuilderService extends SourceEvidenceDiagnosticsBase {
  public constructor(protected readonly logger: StructuredLoggerService) {
    super();
  }

  public build(
    input: BuildSourceEvidenceSegmentsInput,
  ): readonly SourceEvidenceSegment[] {
    const documentationByTrackerSourceId = this.groupDocumentationByTrackerSourceId(
      input.documentationBindings,
    );
    const consumedDocumentation = new Set<string>();
    const trackerSegments = input.trackerTasks.flatMap((task) =>
      this.trackerSegments(task),
    );
    const documentationSegments = input.documentationBindings.flatMap((binding) =>
      this.documentationSegments(binding),
    );
    const segments: SourceEvidenceSegment[] = [];

    for (const task of input.trackerTasks) {
      segments.push(...this.trackerSegments(task));

      for (const binding of documentationByTrackerSourceId.get(task.sourceId) ?? []) {
        consumedDocumentation.add(binding.documentation.sourceId);
        segments.push(...this.documentationSegments(binding));
      }
    }

    for (const binding of input.documentationBindings) {
      if (consumedDocumentation.has(binding.documentation.sourceId)) continue;
      segments.push(...this.documentationSegments(binding));
    }

    this.logSegmentation(input, documentationSegments, trackerSegments, segments);

    return segments;
  }

}
