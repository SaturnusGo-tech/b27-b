import { Injectable } from "@nestjs/common";

import {
  RUNTIME_DIAGNOSTIC_CAUSE_BY_CATEGORY,
  RUNTIME_DIAGNOSTIC_CAUSE_BY_CODE,
  RUNTIME_DIAGNOSTIC_CAUSE_BY_HTTP_STATUS,
  RUNTIME_DIAGNOSTIC_DEFAULT_PROBABLE_CAUSE,
} from "../../constants/runtime-diagnostic/runtime-diagnostic.constants";
import type { RuntimeDiagnosticInput } from "../../types/runtime-diagnostic/runtime-diagnostic.types";

@Injectable()
export class RuntimeDiagnosticCauseResolverService {
  resolve(input: RuntimeDiagnosticInput): string {
    const codeCause = RUNTIME_DIAGNOSTIC_CAUSE_BY_CODE[input.code];
    if (codeCause) {
      return codeCause;
    }

    const statusCause = this.statusCause(input.httpStatus);
    if (statusCause) {
      return statusCause;
    }

    if (this.isTimeout(input.code)) {
      return "Запрос не уложился в таймаут. Вероятны временная деградация сети, медленный upstream или недоступность внешнего сервиса.";
    }

    if (this.isRateLimited(input.code)) {
      return "Внешняя зависимость отклонила запрос из-за квоты или ограничения частоты обращений.";
    }

    const categoryCause = input.category
      ? RUNTIME_DIAGNOSTIC_CAUSE_BY_CATEGORY[input.category]
      : null;

    if (categoryCause) {
      return categoryCause;
    }

    if (input.retryable) {
      return "Backend классифицировал сбой как временный и допускающий повтор выполнения.";
    }

    return RUNTIME_DIAGNOSTIC_DEFAULT_PROBABLE_CAUSE;
  }

  private statusCause(status: number | null | undefined): string | null {
    if (typeof status !== "number" || !Number.isInteger(status)) {
      return null;
    }

    if (status >= 500) {
      return "Внешняя система вернула server-side ошибку 5xx. Вероятен сбой или деградация upstream-сервиса.";
    }

    return RUNTIME_DIAGNOSTIC_CAUSE_BY_HTTP_STATUS[status] ?? null;
  }

  private isTimeout(code: string): boolean {
    return code.toUpperCase().includes("TIMEOUT");
  }

  private isRateLimited(code: string): boolean {
    const normalized = code.toUpperCase();
    return normalized.includes("RATE_LIMIT") || normalized.includes("TOO_MANY_REQUESTS");
  }
}
