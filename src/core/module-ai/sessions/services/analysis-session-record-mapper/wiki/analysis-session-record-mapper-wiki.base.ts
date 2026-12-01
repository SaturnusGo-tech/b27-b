import { Injectable } from "@nestjs/common";

import { AiModelSelectionService } from "../../../../analysis/services/ai-model-selection/ai-model-selection.service";
import type { AnalysisResultArtifact } from "../../../../analysis/types/analysis-result/analysis-result.types";
import type { AnalysisContextCollection } from "../../../../context/types/analysis-context-collection/analysis-context-collection.types";
import {
  type AnalysisTemplateCode,
} from "../../../../templates/types/analysis-template-code/analysis-template-code";
import {
  ANALYSIS_WIKI_DOCUMENTATION_MODES,
  type AnalysisWikiDocumentationRequest,
} from "../../../../documentation/types/analysis-documentation/analysis-documentation.types";
import { ANALYSIS_TEMPLATE_CODES } from "../../../../templates/constants/analysis-template-code/analysis-template-code.constants";
import type { AnalysisTemplateSelection } from "../../../../templates/types/analysis-template/analysis-template.types";
import { LEGACY_DEFAULT_ANALYSIS_TEMPLATE_SELECTION } from "../../../../templates/constants/analysis-template-selection/analysis-template-selection.constants";
import type {
  AnalysisDocumentationBindingInput,
  AnalysisFailure,
  AnalysisSessionRecord,
  AnalysisTrackerReferenceInput,
  AnalysisWarning,
  CreateAnalysisSessionInput,
} from "../../../types/analysis-session/analysis-session.types";
import type { AnalysisSessionRow } from "../../../types/analysis-session-row/analysis-session-row.types";
import type { StoredCreateAnalysisSessionInput } from "../../../types/analysis-session-storage/analysis-session-storage.types";
import { AnalysisSessionRecordMapperServiceRequestBase } from "../request/analysis-session-record-mapper-request.base";

export abstract class AnalysisSessionRecordMapperServiceWikiBase extends AnalysisSessionRecordMapperServiceRequestBase {
  protected normalizeStoredTrackerReferences(
      references: readonly unknown[],
    ): readonly AnalysisTrackerReferenceInput[] {
      if (!Array.isArray(references)) {
        throw new Error("Stored analysis session trackerReferences payload is invalid");
      }
  
      return references.map((reference) => {
        if (typeof reference === "string") {
          return { reference, includeChildTasks: false };
        }
  
        if (!reference || typeof reference !== "object") {
          throw new Error("Stored analysis session tracker reference payload is invalid");
        }
  
        const stored = reference as Record<string, unknown>;
        if (
          typeof stored.reference !== "string" ||
          typeof stored.includeChildTasks !== "boolean"
        ) {
          throw new Error("Stored analysis session tracker reference fields are invalid");
        }
  
        return {
          reference: stored.reference,
          includeChildTasks: stored.includeChildTasks,
        };
      });
    }
  protected normalizeStoredDocumentationBindings(
      bindings: readonly unknown[],
    ): readonly AnalysisDocumentationBindingInput[] {
      if (!Array.isArray(bindings)) {
        throw new Error("Stored analysis session documentationBindings payload is invalid");
      }
  
      return bindings.map((binding) => {
        if (!binding || typeof binding !== "object") {
          throw new Error("Stored analysis session documentation binding payload is invalid");
        }
  
        const stored = binding as Record<string, unknown>;
        if (
          typeof stored.documentationUrl !== "string" ||
          typeof stored.trackerReference !== "string"
        ) {
          throw new Error("Stored analysis session documentation binding fields are invalid");
        }
  
        return {
          documentationUrl: stored.documentationUrl,
          trackerReference: stored.trackerReference,
        };
      });
    }
}
