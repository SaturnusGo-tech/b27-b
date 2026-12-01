export type AnalysisSessionRow = Readonly<{
  session_id: string;
  user_id: string;
  mode: string;
  status: string;
  stage: string;
  revision: number;
  idempotency_key: string | null;
  request_json: string;
  source_context_json: string | null;
  result_json: string | null;
  warnings_json: string;
  error_json: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}>;
