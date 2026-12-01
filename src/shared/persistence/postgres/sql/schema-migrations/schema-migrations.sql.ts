export const CREATE_SCHEMA_MIGRATIONS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )
`;

export const SELECT_APPLIED_SCHEMA_MIGRATIONS_SQL = `
  SELECT name, checksum
  FROM schema_migrations
  ORDER BY name ASC
`;

export const INSERT_SCHEMA_MIGRATION_SQL = `
  INSERT INTO schema_migrations (
    name,
    checksum,
    applied_at
  )
  VALUES ($1, $2, $3)
`;
