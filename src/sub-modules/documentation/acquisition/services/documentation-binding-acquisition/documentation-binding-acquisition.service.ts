// src/sub-modules/documentation/acquisition/services/documentation-binding-acquisition/documentation-binding-acquisition.service.ts

import { Injectable } from "@nestjs/common";

import { AppError } from "../../../../../shared/errors/exceptions/app-error/app-error";
import type {
  BoundDocumentationSource,
  DocumentationBindingAcquisitionProgress,
  DocumentationBindingAcquisitionResult,
  DocumentationBindingAcquisitionWarning,
  NormalizedDocumentationBinding,
} from "../../types/documentation-binding/documentation-binding.types";
import { DocumentationFetchService } from "../documentation-fetch/documentation-fetch.service";
import type { DocumentationBindingProgressHandler } from "../../types/documentation-binding-acquisition/documentation-binding-acquisition.types";

@Injectable()
export class DocumentationBindingAcquisitionService {
  public constructor(
    private readonly documentationFetch: DocumentationFetchService,
  ) {}

  async collect(
    bindings: readonly NormalizedDocumentationBinding[],
    onProgress: DocumentationBindingProgressHandler,
  ): Promise<DocumentationBindingAcquisitionResult> {
    const collected: BoundDocumentationSource[] = [];
    const warnings: DocumentationBindingAcquisitionWarning[] = [];

    for (const binding of bindings) {
      await onProgress({
        type: "documentation_reading",
        sourceId: binding.sourceId,
        trackerKey: binding.trackerKey,
        sourceKind: binding.sourceKind,
        documentationUrl: binding.documentationUrl,
      });

      try {
        const documentation =
          await this.documentationFetch.fetchDocumentation(
            binding.documentationUrl,
            binding.sourceId,
          );

        collected.push({
          trackerKey: binding.trackerKey,
          trackerSourceId: binding.trackerSourceId,
          trackerReference: binding.trackerReference,
          ...(binding.displayName ? { displayName: binding.displayName } : {}),
          sourceKind: binding.sourceKind,
          documentation,
          sourceRole: binding.sourceRole ?? "primary",
          ...(binding.discoveredFromSourceId
            ? { discoveredFromSourceId: binding.discoveredFromSourceId }
            : {}),
          ...(binding.discoveryOrigin
            ? { discoveryOrigin: binding.discoveryOrigin }
            : {}),
          ...(binding.discoveryReason
            ? { discoveryReason: binding.discoveryReason }
            : {}),
        });

        await onProgress({
          type: "documentation_collected",
          sourceId: binding.sourceId,
          trackerKey: binding.trackerKey,
          sourceKind: binding.sourceKind,
          contentFamily: documentation.contentFamily,
          readerToolName: documentation.readerToolName,
          textChars: documentation.text.length,
          truncated: documentation.truncated,
        });
      } catch (error) {
        const warning = this.toWarning(binding, error);
        warnings.push(warning);

        await onProgress({
          type: "documentation_failed",
          sourceId: binding.sourceId,
          trackerKey: binding.trackerKey,
          sourceKind: binding.sourceKind,
          code: warning.code,
          message: warning.message,
          retryable: warning.retryable,
          category: warning.category,
          httpStatus: warning.httpStatus,
          ...(warning.metadata ? { metadata: warning.metadata } : {}),
        });
      }
    }

    return {
      collected,
      warnings,
    };
  }

  private toWarning(
    binding: NormalizedDocumentationBinding,
    error: unknown,
  ): DocumentationBindingAcquisitionWarning {
    if (error instanceof AppError) {
      const status = Number(error.metadata?.status);
      return {
        code: error.code,
        message: error.safeMessage,
        sourceId: binding.sourceId,
        retryable: error.retryable,
        category: error.category,
        httpStatus: Number.isInteger(status) ? status : null,
        ...(error.metadata ? { metadata: error.metadata } : {}),
      };
    }

    return {
      code: "DOCUMENT_SOURCE_UNAVAILABLE",
      message: "Documentation source could not be read and was skipped",
      sourceId: binding.sourceId,
      retryable: false,
      category: null,
      httpStatus: null,
    };
  }
}
