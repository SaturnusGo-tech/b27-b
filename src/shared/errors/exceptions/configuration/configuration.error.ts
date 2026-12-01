import { AppError } from "../app-error/app-error";

export class ConfigurationError extends AppError {
  override readonly category = "configuration" as const;

  constructor(message: string) {
    super("CONFIGURATION_INVALID", 500, message);
  }
}
