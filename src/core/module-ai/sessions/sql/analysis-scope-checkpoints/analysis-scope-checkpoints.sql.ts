export const UPSERT_ANALYSIS_SCOPE_STEP_CHECKPOINT_SQL = `
INSERT INTO analysis_scope_step_checkpoints (
  session_id,
  scope_id,
  checkpoint_key,
  status,
  payload_json,
  observation_json,
  created_at,
  updated_at
) VALUES ($1::uuid, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8)
ON CONFLICT (session_id, scope_id, checkpoint_key)
DO UPDATE SET
  status = EXCLUDED.status,
  payload_json = EXCLUDED.payload_json,
  observation_json = EXCLUDED.observation_json,
  updated_at = EXCLUDED.updated_at`;

const SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINTS_BASE_SQL = `
SELECT
  session_id::text AS session_id,
  scope_id,
  checkpoint_key,
  status,
  payload_json::text AS payload_json,
  observation_json::text AS observation_json,
  created_at,
  updated_at
FROM analysis_scope_step_checkpoints
WHERE session_id = $1::uuid AND scope_id = $2`;

export const SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINTS_SQL = `
${SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINTS_BASE_SQL}
ORDER BY updated_at ASC`;

export const SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINT_SQL = `
${SELECT_ANALYSIS_SCOPE_STEP_CHECKPOINTS_BASE_SQL}
  AND checkpoint_key = $3`;
