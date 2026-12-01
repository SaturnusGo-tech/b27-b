export type AppErrorCategory =
  | "authentication"
  | "business_validation"
  | "external_dependency"
  | "transient_retryable"
  | "pipeline_execution"
  | "persistence"
  | "data_contract"
  | "configuration";

export class AppError extends Error {
  readonly category: AppErrorCategory = "pipeline_execution";
  readonly retryable: boolean = false;

  constructor(
    readonly code: string,
    readonly httpStatus: number,
    readonly safeMessage: string,
    readonly metadata?: Readonly<Record<string, string | number | boolean | null>>,
    options?: ErrorOptions,
  ) {
    super(safeMessage, options);
    this.name = new.target.name;
  }
}
