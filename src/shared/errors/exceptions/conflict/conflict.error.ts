import { AppError } from "../app-error/app-error";

export class StateConflictError extends AppError {
  override readonly category = "business_validation" as const;

  constructor(
    code: string,
    message: string,
    metadata?: Readonly<Record<string, string | number | boolean | null>>,
  ) {
    super(code, 409, message, metadata);
  }
}
