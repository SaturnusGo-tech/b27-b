export const INSERT_EDITABLE_TEST_CASES_SQL = `INSERT INTO editable_test_cases (
  session_id,
  revision,
  cases_json,
  created_at,
  updated_at
) VALUES ($1::uuid, 1, $2::jsonb, $3, $4)
ON CONFLICT (session_id) DO NOTHING`;

export const SELECT_OWNED_EDITABLE_TEST_CASES_SQL = `SELECT
  editable.session_id::text AS session_id,
  editable.revision,
  editable.cases_json::text AS cases_json,
  editable.created_at,
  editable.updated_at
FROM editable_test_cases AS editable
INNER JOIN analysis_sessions AS session
  ON session.session_id = editable.session_id
WHERE editable.session_id = $1::uuid AND session.user_id = $2`;

export const UPDATE_EDITABLE_TEST_CASES_SQL = `UPDATE editable_test_cases
SET revision = $1, cases_json = $2::jsonb, updated_at = $3
WHERE session_id = $4::uuid AND revision = $5`;

export const SELECT_OWNED_EDITABLE_TEST_CASES_FOR_UPDATE_SQL = `${SELECT_OWNED_EDITABLE_TEST_CASES_SQL}
FOR UPDATE OF editable`;
