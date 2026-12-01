import { Injectable } from "@nestjs/common";

import { RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS } from "../../constants/runtime-diagnostic/runtime-diagnostic.constants";
import type {
  RuntimeDiagnosticInput,
  RuntimeDiagnosticPayload,
} from "../../types/runtime-diagnostic/runtime-diagnostic.types";
import { RuntimeDiagnosticCauseResolverService } from "../runtime-diagnostic-cause-resolver/runtime-diagnostic-cause-resolver.service";
import { RuntimeDiagnosticMarkdownService } from "../runtime-diagnostic-markdown/runtime-diagnostic-markdown.service";

@Injectable()
export class RuntimeDiagnosticPayloadService {
  public constructor(
    private readonly causes: RuntimeDiagnosticCauseResolverService,
    private readonly markdown: RuntimeDiagnosticMarkdownService,
  ) {}

  create(input: RuntimeDiagnosticInput): RuntimeDiagnosticPayload {
    const probableCause = this.causes.resolve(input);
    const markdown = this.markdown.render({ ...input, probableCause });

    return {
      [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.severity]: input.severity,
      [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.module]: input.module,
      [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.location]: input.location,
      [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.operation]: input.operation,
      [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.code]: input.code,
      [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.probableCause]: probableCause,
      [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.markdown]: markdown,
      ...(this.hasHttpStatus(input.httpStatus)
        ? { [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.httpStatus]: input.httpStatus }
        : {}),
      ...(typeof input.retryable === "boolean"
        ? { [RUNTIME_DIAGNOSTIC_PAYLOAD_KEYS.retryable]: input.retryable }
        : {}),
    };
  }

  private hasHttpStatus(status: number | null | undefined): status is number {
    return Number.isInteger(status);
  }
}
