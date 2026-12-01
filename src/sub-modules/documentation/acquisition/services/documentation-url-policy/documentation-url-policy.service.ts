import { Injectable } from "@nestjs/common";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { DomainValidationError } from "../../../../../shared/errors/exceptions/validation/validation.error";
import type { SafeDocumentationTarget } from "../../types/documentation/documentation.types";

export type DocumentationUrlPolicyOptions = Readonly<{
  allowHttp: boolean;
}>;

@Injectable()
export class DocumentationUrlPolicyService {
  async assertSafe(
    rawUrl: string,
    options: DocumentationUrlPolicyOptions,
  ): Promise<SafeDocumentationTarget> {
    const url = this.parseUrl(rawUrl, options);
    const host = url.hostname.toLowerCase();

    if (this.isProhibitedHost(host)) {
      throw new DomainValidationError(
        "DOCUMENT_URL_UNSAFE_HOST",
        "Documentation URL host is not allowed",
      );
    }

    const addresses = isIP(host) ? [host] : await this.resolveHost(host);
    if (addresses.length === 0) {
      throw new DomainValidationError(
        "DOCUMENT_URL_DNS_EMPTY",
        "Documentation URL host did not resolve to an address",
      );
    }
    if (addresses.some((address) => this.isPrivateOrReservedIp(address))) {
      throw new DomainValidationError(
        "DOCUMENT_URL_PRIVATE_NETWORK",
        "Documentation URL resolves to a prohibited network",
      );
    }

    return { url, addresses };
  }

  private parseUrl(rawUrl: string, options: DocumentationUrlPolicyOptions): URL {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      throw new DomainValidationError("DOCUMENT_URL_INVALID", "Documentation URL is invalid");
    }

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new DomainValidationError(
        "DOCUMENT_URL_SCHEME_INVALID",
        "Documentation URL must use HTTPS",
      );
    }
    if (url.protocol === "http:" && !options.allowHttp) {
      throw new DomainValidationError(
        "DOCUMENT_URL_SCHEME_INSECURE",
        "Documentation URL must use HTTPS",
      );
    }
    if (!url.hostname) {
      throw new DomainValidationError("DOCUMENT_URL_HOST_INVALID", "Documentation URL host is invalid");
    }
    return url;
  }

  private async resolveHost(host: string): Promise<readonly string[]> {
    try {
      const records = await lookup(host, { all: true, verbatim: true });
      return records.map((record) => record.address);
    } catch {
      throw new DomainValidationError(
        "DOCUMENT_URL_DNS_FAILED",
        "Documentation URL host could not be resolved",
      );
    }
  }

  private isProhibitedHost(host: string): boolean {
    return (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "[::1]"
    );
  }

  private isPrivateOrReservedIp(ip: string): boolean {
    if (ip.includes(".")) return this.isPrivateIpv4(ip);
    return this.isPrivateIpv6(ip.toLowerCase());
  }

  private isPrivateIpv4(ip: string): boolean {
    const parts = ip.split(".").map((part) => Number(part));
    if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
      return true;
    }

    const [a = -1, b = -1, c = -1] = parts;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 198 && b === 18) ||
      (a === 198 && b === 19) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    );
  }

  private isPrivateIpv6(ip: string): boolean {
    return (
      ip === "::" ||
      ip === "::1" ||
      ip.startsWith("fe80:") ||
      ip.startsWith("fe90:") ||
      ip.startsWith("fea0:") ||
      ip.startsWith("feb0:") ||
      ip.startsWith("fc") ||
      ip.startsWith("fd")
    );
  }
}
