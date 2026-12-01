export const buildAnalysisHistoryListSql = (
  cursorPredicate: string,
  limitIndex: "$2" | "$3",
): string => `SELECT
  history.history_number,
  session.session_id::text AS session_id,
  session.user_id,
  session.mode,
  session.status,
  session.request_json::text AS request_json,
  session.result_json::text AS result_json,
  session.created_at,
  session.completed_at
FROM analysis_history_entries AS history
INNER JOIN analysis_sessions AS session
  ON session.session_id = history.session_id
WHERE history.user_id = $1${cursorPredicate}
ORDER BY history.history_number DESC
LIMIT ${limitIndex}`;
