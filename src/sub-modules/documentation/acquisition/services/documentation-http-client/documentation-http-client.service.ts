import { Injectable } from "@nestjs/common";
import { isIP } from "node:net";

import { TransientDependencyError } from "../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import { AppMetricsService } from "../../../../../shared/observability/services/app-metrics/app-metrics.service";
import { StructuredLoggerService } from "../../../../../shared/observability/services/structured-logger/structured-logger.service";
import type {
  DocumentationHttpResponse,
  SafeDocumentationTarget,
} from "../../types/documentation/documentation.types";
import { DocumentationHttpRequestService } from "../documentation-http-request/documentation-http-request.service";

@Injectable()
export class DocumentationHttpClientService {
  public constructor(
    private readonly requests: DocumentationHttpRequestService,
    private readonly metrics: AppMetricsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async get(
    target: SafeDocumentationTarget,
  ): Promise<DocumentationHttpResponse> {
    const startedAt = Date.now();
    let lastError: unknown = null;

    for (const address of this.preferredAddresses(target.addresses)) {
      try {
        const response = await this.requests.requestAddress(target, address);
        this.metrics.observedExternal(
          "documentation",
          "success",
          this.secondsSince(startedAt),
        );
        return response;
      } catch (error) {
        lastError = error;

        if (!this.shouldTryNextAddress(error)) {
          this.reportFailure(target, error, startedAt);
          throw error;
        }
      }
    }

    const failure =
      lastError ??
      new TransientDependencyError(
        "DOCUMENT_FETCH_FAILED",
        "Documentation source could not be read",
      );

    this.reportFailure(target, failure, startedAt);
    throw failure;
  }

  private preferredAddresses(
    addresses: readonly string[],
  ): readonly string[] {
    const unique = [...new Set(addresses)];
    const ipv4 = unique.filter((address) => isIP(address) === 4);
    const ipv6 = unique.filter((address) => isIP(address) === 6);
    return [...ipv4, ...ipv6];
  }

  private shouldTryNextAddress(error: unknown): boolean {
    return (
      error instanceof TransientDependencyError &&
      (error.code === "DOCUMENT_FETCH_TIMEOUT" ||
        error.code === "DOCUMENT_FETCH_FAILED")
    );
  }

  private reportFailure(
    target: SafeDocumentationTarget,
    error: unknown,
    startedAt: number,
  ): void {
    const code =
      error instanceof ExternalSourceError ||
      error instanceof TransientDependencyError
        ? error.code
        : "DOCUMENT_FETCH_FAILED";

    this.metrics.observedExternal(
      "documentation",
      "failure",
      this.secondsSince(startedAt),
    );
    this.metrics.failedExternal("documentation", code);

    const causeCode = this.failureCauseCode(error);
    this.logger.warn("Documentation HTTP request failed", {
      provider: "documentation",
      code,
      hostname: target.url.hostname,
      ...(causeCode ? { causeCode } : {}),
    });
  }

  private failureCauseCode(error: unknown): string | null {
    if (
      !(error instanceof ExternalSourceError) &&
      !(error instanceof TransientDependencyError)
    ) {
      return null;
    }

    const causeCode = error.metadata?.causeCode;
    return typeof causeCode === "string" && causeCode.trim()
      ? causeCode
      : null;
  }

  private secondsSince(startedAt: number): number {
    return Math.max((Date.now() - startedAt) / 1000, 0);
  }
}
