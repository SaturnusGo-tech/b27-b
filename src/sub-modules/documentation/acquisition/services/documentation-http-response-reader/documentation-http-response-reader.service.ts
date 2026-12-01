import { Injectable } from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import {
  createBrotliDecompress,
  createGunzip,
  createInflate,
} from "node:zlib";

import { AppConfigService } from "../../../../../shared/config/services/app-config/app-config.service";
import { ExternalSourceError } from "../../../../../shared/errors/exceptions/external-source/external-source.error";
import type { DocumentationHttpResponse } from "../../types/documentation/documentation.types";

@Injectable()
export class DocumentationHttpResponseReaderService {
  public constructor(private readonly config: AppConfigService) {}

  async consume(response: IncomingMessage): Promise<DocumentationHttpResponse> {
    const statusCode = response.statusCode ?? 0;
    const location = this.header(response.headers.location);
    const contentType = this.header(response.headers["content-type"]);
    const contentEncoding = this.header(response.headers["content-encoding"]);

    if (this.isRedirect(statusCode)) {
      response.resume();
      return { statusCode, location, contentType, body: Buffer.alloc(0) };
    }

    const body = await this.readBounded(response, contentEncoding);
    return { statusCode, location, contentType, body };
  }

  private async readBounded(
    response: IncomingMessage,
    contentEncoding: string | null,
  ): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let total = 0;
    const stream = this.decodeResponseBody(response, contentEncoding);

    for await (const rawChunk of stream) {
      const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
      total += chunk.byteLength;

      if (total > this.config.documentLimits.maxBytes) {
        response.destroy();
        throw new ExternalSourceError(
          "DOCUMENT_BODY_TOO_LARGE",
          "Documentation source is too large",
        );
      }

      chunks.push(chunk);
    }

    return Buffer.concat(chunks);
  }

  private decodeResponseBody(
    response: IncomingMessage,
    rawEncoding: string | null,
  ): AsyncIterable<Buffer | string> {
    const encoding = String(rawEncoding ?? "identity")
      .split(",")[0]
      ?.trim()
      .toLowerCase();

    if (!encoding || encoding === "identity") return response;
    if (encoding === "gzip" || encoding === "x-gzip") return response.pipe(createGunzip());
    if (encoding === "deflate") return response.pipe(createInflate());
    if (encoding === "br") return response.pipe(createBrotliDecompress());

    response.destroy();
    throw new ExternalSourceError(
      "DOCUMENT_CONTENT_ENCODING_UNSUPPORTED",
      "Documentation source content encoding is not supported",
      { encoding },
    );
  }

  private header(value: string | string[] | undefined): string | null {
    return Array.isArray(value) ? value[0] ?? null : value ?? null;
  }

  private isRedirect(status: number): boolean {
    return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
  }
}
