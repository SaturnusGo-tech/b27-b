import { AppError } from "../app-error/app-error";

export class AiOutputError extends AppError {
  override readonly category = "data_contract" as const;

  constructor(
    code: string,
    safeMessage: string,
    metadata?: Readonly<Record<string, string | number | boolean | null>>,
  ) {
    super(code, 502, safeMessage, metadata);
  }
}
