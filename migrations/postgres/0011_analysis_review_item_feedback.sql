CREATE TABLE IF NOT EXISTS analysis_review_item_feedback (
  session_id UUID NOT NULL REFERENCES analysis_sessions(session_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_kind TEXT NOT NULL CHECK (item_kind IN ('finding', 'question')),
  section_key TEXT,
  vote TEXT NOT NULL CHECK (vote IN ('positive', 'negative')),
  reason_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  comment TEXT NOT NULL DEFAULT '',
  item_title TEXT NOT NULL DEFAULT '',
  item_excerpt TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (session_id, user_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_analysis_review_item_feedback_session
  ON analysis_review_item_feedback(session_id, user_id);

CREATE INDEX IF NOT EXISTS idx_analysis_review_item_feedback_item
  ON analysis_review_item_feedback(item_id);

CREATE INDEX IF NOT EXISTS idx_analysis_review_item_feedback_vote
  ON analysis_review_item_feedback(vote);
