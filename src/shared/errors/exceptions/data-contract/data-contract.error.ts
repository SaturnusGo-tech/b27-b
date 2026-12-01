import { AppError } from "../app-error/app-error";

export class DataContractError extends AppError {
  override readonly category = "data_contract" as const;

  constructor(
    code: string,
    safeMessage: string,
    metadata?: Readonly<Record<string, string | number | boolean | null>>,
    options?: ErrorOptions,
  ) {
    super(code, 500, safeMessage, metadata, options);
  }
}
