import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import type {
  AnalysisVisualTraceProgressEvent,
  AnalysisVisualTraceTarget,
} from "../../types/analysis-visual-trace/analysis-visual-trace.types";
import { AnalysisVisualTraceTargetResolverServiceSurfaceBase } from "./surface/analysis-visual-trace-target-resolver-surface.base";

@Injectable()
export class AnalysisVisualTraceTargetResolverService extends AnalysisVisualTraceTargetResolverServiceSurfaceBase {
  public constructor(protected readonly config: AppConfigService) {
      super();
    }
}
