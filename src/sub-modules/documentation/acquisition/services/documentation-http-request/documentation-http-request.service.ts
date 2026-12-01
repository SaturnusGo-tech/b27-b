import { Injectable } from "@nestjs/common";
import type { IncomingMessage, RequestOptions } from "node:http";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import type { LookupFunction } from "node:net";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { TransientDependencyError } from "../../../../../shared/errors/exceptions/transient-dependency/transient-dependency.error";
import type {
  DocumentationHttpResponse,
  SafeDocumentationTarget,
} from "../../types/documentation/documentation.types";
import { DocumentationHttpResponseReaderService } from "../documentation-http-response-reader/documentation-http-response-reader.service";

@Injectable()
export class DocumentationHttpRequestService {
  public constructor(
    private readonly config: AppConfigService,
    private readonly responseReader: DocumentationHttpResponseReaderService,
  ) {}

  async requestAddress(
    target: SafeDocumentationTarget,
    address: string,
  ): Promise<DocumentationHttpResponse> {
    const timeoutMs = this.config.documentLimits.requestTimeoutMs;

    return new Promise<DocumentationHttpResponse>((resolve, reject) => {
      let settled = false;
      let timedOut = false;

      const settleResolve = (response: DocumentationHttpResponse): void => {
        if (settled) return;
        settled = true;
        clearTimeout(totalTimeout);
        resolve(response);
      };

      const settleReject = (error: unknown): void => {
        if (settled) return;
        settled = true;
        clearTimeout(totalTimeout);
        reject(error);
      };

      const request = this.transport(target.url.protocol)(
        target.url.toString(),
        this.options(target, address),
        (incoming: IncomingMessage) => {
          this.responseReader.consume(incoming).then(settleResolve, settleReject);
        },
      );

      const totalTimeout = setTimeout(() => {
        timedOut = true;
        request.destroy(new Error("documentation deadline exceeded"));
      }, timeoutMs);

      request.setTimeout(timeoutMs, () => {
        timedOut = true;
        request.destroy(new Error("documentation socket timeout"));
      });

      request.once("error", (cause) => {
        const metadata = this.socketFailureMetadata(cause);
        const options = cause instanceof Error ? { cause } : undefined;
        settleReject(
          new TransientDependencyError(
            timedOut ? "DOCUMENT_FETCH_TIMEOUT" : "DOCUMENT_FETCH_FAILED",
            "Documentation source could not be read",
            metadata,
            options,
          ),
        );
      });

      request.end();
    });
  }

  private transport(protocol: string): typeof httpRequest {
    return protocol === "https:" ? httpsRequest : httpRequest;
  }

  private options(target: SafeDocumentationTarget, address: string): RequestOptions {
    return {
      method: "GET",
      headers: this.headers(),
      lookup: this.pinnedLookup(address),
    };
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: [
        "text/html",
        "application/xhtml+xml",
        "text/plain",
        "text/markdown",
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
        "text/csv",
        "image/png",
        "image/jpeg",
        "image/webp",
        "image/gif",
      ].join(","),
      "Accept-Encoding": "gzip, deflate, br",
      "User-Agent": "SovaAnalysisBot/1.0",
    };

    return headers;
  }

  private pinnedLookup(address: string): LookupFunction {
    return (_hostname, options, callback): void => {
      const family = isIP(address);

      queueMicrotask(() => {
        if (options.family && options.family !== family) {
          callback(new Error("Requested address family is unavailable") as NodeJS.ErrnoException, "", 0);
          return;
        }

        if (options.all) {
          callback(null, [{ address, family }]);
          return;
        }

        callback(null, address, family);
      });
    };
  }

  private socketFailureMetadata(
    cause: unknown,
  ): Readonly<Record<string, string | number | boolean | null>> | undefined {
    const causeCode = cause instanceof Error
      ? (cause as NodeJS.ErrnoException).code
      : undefined;

    return typeof causeCode === "string" && causeCode.trim()
      ? { causeCode }
      : undefined;
  }
}
