import { Injectable } from "@nestjs/common";

import { AiModelSelectionService } from "../../../analysis/services/ai-model-selection/ai-model-selection.service";
import type { AnalysisResultArtifact } from "../../../analysis/types/analysis-result/analysis-result.types";
import type { AnalysisContextCollection } from "../../../context/types/analysis-context-collection/analysis-context-collection.types";
import {
  type AnalysisTemplateCode,
} from "../../../templates/types/analysis-template-code/analysis-template-code";
import {
  ANALYSIS_WIKI_DOCUMENTATION_MODES,
  type AnalysisWikiDocumentationRequest,
} from "../../../documentation/types/analysis-documentation/analysis-documentation.types";
import { ANALYSIS_TEMPLATE_CODES } from "../../../templates/constants/analysis-template-code/analysis-template-code.constants";
import type { AnalysisTemplateSelection } from "../../../templates/types/analysis-template/analysis-template.types";
import { LEGACY_DEFAULT_ANALYSIS_TEMPLATE_SELECTION } from "../../../templates/constants/analysis-template-selection/analysis-template-selection.constants";
import type {
  AnalysisDocumentationBindingInput,
  AnalysisFailure,
  AnalysisSessionRecord,
  AnalysisTrackerReferenceInput,
  AnalysisWarning,
  CreateAnalysisSessionInput,
} from "../../types/analysis-session/analysis-session.types";
import type { AnalysisSessionRow } from "../../types/analysis-session-row/analysis-session-row.types";
import type { StoredCreateAnalysisSessionInput } from "../../types/analysis-session-storage/analysis-session-storage.types";
import { AnalysisSessionRecordMapperServiceWikiBase } from "./wiki/analysis-session-record-mapper-wiki.base";

@Injectable()
export class AnalysisSessionRecordMapperService extends AnalysisSessionRecordMapperServiceWikiBase {
  public constructor(protected readonly modelSelection: AiModelSelectionService) {
      super();
    }
}
