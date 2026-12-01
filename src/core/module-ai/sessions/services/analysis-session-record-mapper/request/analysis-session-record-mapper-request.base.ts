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
import { AnalysisSessionRecordMapperServiceMappingBase } from "../mapping/analysis-session-record-mapper-mapping.base";

export abstract class AnalysisSessionRecordMapperServiceRequestBase extends AnalysisSessionRecordMapperServiceMappingBase {
  protected normalizeStoredTemplate(raw: unknown): AnalysisTemplateSelection {
      if (raw === undefined || raw === null) {
        return LEGACY_DEFAULT_ANALYSIS_TEMPLATE_SELECTION;
      }
  
      if (!raw || typeof raw !== "object") {
        throw new Error("Stored analysis session template payload is invalid");
      }
  
      const stored = raw as Record<string, unknown>;
      if (
        typeof stored.code !== "string" ||
        typeof stored.version !== "string" ||
        !ANALYSIS_TEMPLATE_CODES.includes(stored.code as AnalysisTemplateCode)
      ) {
        throw new Error("Stored analysis session template fields are invalid");
      }
  
      return {
        code: stored.code as AnalysisTemplateCode,
        version: stored.version,
      };
    }
  protected normalizeStoredWikiDocumentation(
      raw: unknown,
    ): AnalysisWikiDocumentationRequest {
      if (raw === undefined || raw === null) {
        return this.defaultWikiDocumentation();
      }
  
      if (!raw || typeof raw !== "object") {
        throw new Error("Stored analysis session wikiDocumentation payload is invalid");
      }
  
      const stored = raw as Record<string, unknown>;
      const mode = stored.mode;
      if (
        typeof mode !== "string" ||
        !ANALYSIS_WIKI_DOCUMENTATION_MODES.includes(
          mode as AnalysisWikiDocumentationRequest["mode"],
        )
      ) {
        throw new Error("Stored analysis session wikiDocumentation mode is invalid");
      }
  
      return {
        writeConsent: stored.writeConsent === true,
        mode: mode as AnalysisWikiDocumentationRequest["mode"],
        targetRootSlug: this.normalizeOptionalStoredString(stored.targetRootSlug),
        parentPageSlug: this.normalizeOptionalStoredString(stored.parentPageSlug),
        pageSlug: this.normalizeOptionalStoredString(stored.pageSlug),
        title: this.normalizeOptionalStoredString(stored.title),
      };
    }
  protected defaultWikiDocumentation(): AnalysisWikiDocumentationRequest {
      return {
        writeConsent: false,
        mode: "draft_only",
        targetRootSlug: null,
        parentPageSlug: null,
        pageSlug: null,
        title: null,
      };
    }
  protected normalizeOptionalStoredString(raw: unknown): string | null {
      if (raw === undefined || raw === null) return null;
      if (typeof raw !== "string") {
        throw new Error("Stored analysis session optional string payload is invalid");
      }
      const normalized = raw.trim();
      return normalized ? normalized : null;
    }
}
