import { AppError } from "../app-error/app-error";

export class ResourceNotFoundError extends AppError {
  override readonly category = "business_validation" as const;

  constructor(resource: string) {
    super("RESOURCE_NOT_FOUND", 404, `${resource} was not found`);
  }
}
