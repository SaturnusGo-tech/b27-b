export type RuntimeDiagnosticSeverity = "warning" | "error";

export type RuntimeDiagnosticMetadata = Readonly<
  Record<string, string | number | boolean | null>
>;

export type RuntimeDiagnosticPayload = RuntimeDiagnosticMetadata;

export type RuntimeDiagnosticInput = Readonly<{
  severity: RuntimeDiagnosticSeverity;
  module: string;
  location: string;
  operation: string;
  stage: string;
  code: string;
  message: string;
  retryable?: boolean;
  category?: string | null;
  httpStatus?: number | null;
  metadata?: RuntimeDiagnosticMetadata;
}>;

export type RuntimeDiagnosticDescriptor = RuntimeDiagnosticInput &
  Readonly<{
    probableCause: string;
  }>;
