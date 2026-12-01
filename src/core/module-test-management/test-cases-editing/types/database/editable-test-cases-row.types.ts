export type EditableTestCasesRow = Readonly<{
  session_id: string;
  revision: number;
  cases_json: string;
  created_at: string;
  updated_at: string;
}>;
