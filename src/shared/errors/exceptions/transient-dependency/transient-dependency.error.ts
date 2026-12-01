import { AppError } from "../app-error/app-error";

export class TransientDependencyError extends AppError {
  override readonly category = "transient_retryable" as const;
  override readonly retryable = true as const;

  constructor(
    code: string,
    safeMessage: string,
    metadata?: Readonly<Record<string, string | number | boolean | null>>,
    options?: ErrorOptions,
  ) {
    super(code, 502, safeMessage, metadata, options);
  }
}
