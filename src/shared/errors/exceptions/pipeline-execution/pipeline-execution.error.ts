import { AppError } from "../app-error/app-error";

export class PipelineExecutionError extends AppError {
  override readonly category = "pipeline_execution" as const;

  constructor(
    code: string,
    safeMessage: string,
    metadata?: Readonly<Record<string, string | number | boolean | null>>,
    options?: ErrorOptions,
  ) {
    super(code, 500, safeMessage, metadata, options);
  }
}
