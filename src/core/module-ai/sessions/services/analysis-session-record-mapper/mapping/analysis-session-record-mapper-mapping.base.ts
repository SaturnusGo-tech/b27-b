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
import { AnalysisSessionRecordMapperServiceRuntimeBase } from "../runtime/analysis-session-record-mapper-runtime.base";

export abstract class AnalysisSessionRecordMapperServiceMappingBase extends AnalysisSessionRecordMapperServiceRuntimeBase {
  map(row: AnalysisSessionRow): AnalysisSessionRecord {
      return {
        sessionId: row.session_id,
        mode: row.mode as AnalysisSessionRecord["mode"],
        status: row.status as AnalysisSessionRecord["status"],
        stage: row.stage as AnalysisSessionRecord["stage"],
        revision: row.revision,
        idempotencyKey: row.idempotency_key,
        request: this.parseRequest(row.request_json),
        sourceContext: row.source_context_json
          ? (JSON.parse(row.source_context_json) as AnalysisContextCollection)
          : null,
        result: row.result_json
          ? (JSON.parse(row.result_json) as AnalysisResultArtifact)
          : null,
        warnings: JSON.parse(row.warnings_json) as AnalysisWarning[],
        error: row.error_json
          ? (JSON.parse(row.error_json) as AnalysisFailure)
          : null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        completedAt: row.completed_at,
      };
    }
  protected parseRequest(raw: string): CreateAnalysisSessionInput {
      const parsed = JSON.parse(raw) as StoredCreateAnalysisSessionInput;
  
      return {
        displayName: this.normalizeOptionalStoredString(parsed.displayName),
        trackerReferences: this.normalizeStoredTrackerReferences(
          parsed.trackerReferences ?? [],
        ),
        documentationBindings: this.normalizeStoredDocumentationBindings(
          parsed.documentationBindings ?? [],
        ),
        mode: parsed.mode,
        modelSelection: this.normalizeStoredModelSelection(parsed.modelSelection),
        language: this.normalizeStoredLanguage(parsed.language),
        template: this.normalizeStoredTemplate(parsed.template),
        populateTrackerTask: this.normalizeStoredPopulateTrackerTask(
          parsed.populateTrackerTask,
        ),
        publishTestCasesToTms: this.normalizeStoredPublishTestCasesToTms(
          parsed.publishTestCasesToTms,
        ),
        wikiDocumentation: this.normalizeStoredWikiDocumentation(
          parsed.wikiDocumentation,
        ),
        idempotencyKey: parsed.idempotencyKey,
      };
    }
  protected normalizeStoredLanguage(raw: unknown): "ru" | "en" {
      if (raw === undefined || raw === null) return "ru";
      if (raw === "ru" || raw === "en") return raw;
      throw new Error("Stored analysis session language payload is invalid");
    }
  protected normalizeStoredModelSelection(
      raw: unknown,
    ): CreateAnalysisSessionInput["modelSelection"] {
      if (raw === undefined || raw === null) {
        return this.modelSelection.normalize(null);
      }
  
      if (!raw || typeof raw !== "object") {
        throw new Error("Stored analysis session modelSelection payload is invalid");
      }
  
      const stored = raw as Record<string, unknown>;
      return this.modelSelection.normalize({
        mode: stored.mode === "internal" || stored.mode === "external"
          ? stored.mode
          : undefined,
        modelId: typeof stored.modelId === "string" ? stored.modelId : null,
      });
    }
  protected normalizeStoredPopulateTrackerTask(raw: unknown): boolean {
      if (raw === undefined || raw === null) return false;
      if (typeof raw === "boolean") return raw;
      throw new Error("Stored analysis session populateTrackerTask payload is invalid");
    }
  protected normalizeStoredPublishTestCasesToTms(raw: unknown): boolean {
      if (raw === undefined || raw === null) return false;
      if (typeof raw === "boolean") return raw;
      throw new Error("Stored analysis session publishTestCasesToTms payload is invalid");
    }
}
