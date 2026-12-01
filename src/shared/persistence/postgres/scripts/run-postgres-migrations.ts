import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Client } from "pg";

import { bootstrapEnvironment } from "../../../config/bootstrap/bootstrap-environment";
import {
  CREATE_SCHEMA_MIGRATIONS_TABLE_SQL,
  INSERT_SCHEMA_MIGRATION_SQL,
  SELECT_APPLIED_SCHEMA_MIGRATIONS_SQL,
} from "../sql/schema-migrations/schema-migrations.sql";

const readRequired = (key: string): string => {
  const value = String(process.env[key] ?? "").trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
};

const readInteger = (key: string, fallback: number): number => {
  const raw = String(process.env[key] ?? "").trim();
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${key} must be a positive integer`);
  }
  return parsed;
};

const readBoolean = (key: string, fallback: boolean): boolean => {
  const raw = String(process.env[key] ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  if (raw === "true" || raw === "1" || raw === "yes") return true;
  if (raw === "false" || raw === "0" || raw === "no") return false;
  throw new Error(`${key} must be a boolean`);
};

const migrationsRoot = resolve(process.cwd(), "migrations/postgres");

const createClient = (): Client =>
  new Client({
  host: readRequired("POSTGRES_HOST"),
  port: readInteger("POSTGRES_PORT", 5432),
  database: readRequired("POSTGRES_DATABASE"),
  user: readRequired("POSTGRES_USER"),
  password: readRequired("POSTGRES_PASSWORD"),
  ssl: readBoolean("POSTGRES_SSL", false)
    ? {
        rejectUnauthorized: readBoolean(
          "POSTGRES_SSL_REJECT_UNAUTHORIZED",
          true,
        ),
      }
    : false,
});

const checksum = (sql: string): string =>
  createHash("sha256").update(sql).digest("hex");

const bootstrapMigrationRegistry = async (client: Client): Promise<void> => {
  await client.query(CREATE_SCHEMA_MIGRATIONS_TABLE_SQL);
};

const readApplied = async (
  client: Client,
): Promise<ReadonlyMap<string, string>> => {
  const result = await client.query<{ name: string; checksum: string }>(
    SELECT_APPLIED_SCHEMA_MIGRATIONS_SQL,
  );
  return new Map(result.rows.map((row) => [row.name, row.checksum]));
};

const applyMigration = async (
  client: Client,
  name: string,
  sql: string,
): Promise<void> => {
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query(
      INSERT_SCHEMA_MIGRATION_SQL,
      [name, checksum(sql), new Date().toISOString()],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
};

const main = async (): Promise<void> => {
  await bootstrapEnvironment();

  const client = createClient();

  await client.connect();
  try {
    await bootstrapMigrationRegistry(client);
    const applied = await readApplied(client);
    const names = (await readdir(migrationsRoot))
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort((left, right) => left.localeCompare(right));

    for (const name of names) {
      const sql = await readFile(resolve(migrationsRoot, name), "utf8");
      const existingChecksum = applied.get(name);
      const nextChecksum = checksum(sql);

      if (existingChecksum) {
        if (existingChecksum !== nextChecksum) {
          throw new Error(`Migration checksum mismatch: ${name}`);
        }
        continue;
      }

      await applyMigration(client, name, sql);
      process.stdout.write(`Applied migration ${name}\n`);
    }
  } finally {
    await client.end();
  }
};

void main();
