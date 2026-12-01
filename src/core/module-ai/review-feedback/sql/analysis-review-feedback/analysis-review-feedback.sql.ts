export const SELECT_OWNED_REVIEW_FEEDBACK_SQL = `SELECT
  feedback.session_id::text AS session_id,
  feedback.scope_id,
  feedback.item_id,
  feedback.item_kind,
  feedback.section_key,
  feedback.vote,
  feedback.reason_codes::text AS reason_codes,
  feedback.comment,
  feedback.item_title,
  feedback.item_excerpt,
  feedback.created_at,
  feedback.updated_at
FROM analysis_review_item_feedback AS feedback
INNER JOIN analysis_sessions AS session
  ON session.session_id = feedback.session_id
WHERE feedback.session_id = $1::uuid AND feedback.user_id = $2
  AND session.user_id = $2
ORDER BY feedback.updated_at DESC, feedback.item_id ASC`;

export const UPSERT_OWNED_REVIEW_FEEDBACK_SQL = `INSERT INTO analysis_review_item_feedback (
  session_id,
  user_id,
  scope_id,
  item_id,
  item_kind,
  section_key,
  vote,
  reason_codes,
  comment,
  item_title,
  item_excerpt,
  created_at,
  updated_at
)
SELECT
  session.session_id,
  $2,
  $3,
  $4,
  $5,
  $6,
  $7,
  $8::jsonb,
  $9,
  $10,
  $11,
  $12,
  $12
FROM analysis_sessions AS session
WHERE session.session_id = $1::uuid AND session.user_id = $2
ON CONFLICT (session_id, user_id, item_id)
DO UPDATE SET
  scope_id = EXCLUDED.scope_id,
  item_kind = EXCLUDED.item_kind,
  section_key = EXCLUDED.section_key,
  vote = EXCLUDED.vote,
  reason_codes = EXCLUDED.reason_codes,
  comment = EXCLUDED.comment,
  item_title = EXCLUDED.item_title,
  item_excerpt = EXCLUDED.item_excerpt,
  updated_at = EXCLUDED.updated_at
RETURNING
  session_id::text AS session_id,
  scope_id,
  item_id,
  item_kind,
  section_key,
  vote,
  reason_codes::text AS reason_codes,
  comment,
  item_title,
  item_excerpt,
  created_at,
  updated_at`;
