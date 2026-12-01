import { AppError } from "../app-error/app-error";

export class ExternalSourceError extends AppError {
  override readonly category = "external_dependency" as const;

  constructor(
    code: string,
    safeMessage: string,
    metadata?: Readonly<Record<string, string | number | boolean | null>>,
    options?: ErrorOptions,
  ) {
    super(code, 502, safeMessage, metadata, options);
  }
}
