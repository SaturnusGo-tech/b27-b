import { AppError } from "../app-error/app-error";

export class AuthenticationError extends AppError {
  override readonly category = "authentication" as const;

  constructor(
    code: string,
    message: string,
    metadata?: Readonly<Record<string, string | number | boolean | null>>,
  ) {
    super(code, 401, message, metadata);
  }
}
