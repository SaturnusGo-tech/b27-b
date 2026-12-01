import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { AsyncLocalStorage } from "node:async_hooks";
import { Pool } from "pg";
import type { PoolClient, QueryResult, QueryResultRow } from "pg";

import { AppConfigService } from "../../../../config/services/app-config/app-config.service";
import { ConfigurationError } from "../../../../errors/exceptions/configuration/configuration.error";
import { PersistenceError } from "../../../../errors/exceptions/persistence/persistence.error";

type SqlParams = readonly unknown[];

@Injectable()
export class PostgresDatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly clientStore = new AsyncLocalStorage<PoolClient>();
  private pool: Pool | null = null;

  public constructor(private readonly config: AppConfigService) {}

  onModuleInit(): void {
    try {
      this.pool = new Pool({
        host: this.config.postgres.host,
        port: this.config.postgres.port,
        database: this.config.postgres.database,
        user: this.config.postgres.user,
        password: this.config.postgres.password,
        max: this.config.postgres.poolSize,
        connectionTimeoutMillis: this.config.postgres.connectionTimeoutMs,
        idleTimeoutMillis: this.config.postgres.idleTimeoutMs,
        ssl: this.config.postgres.ssl
          ? { rejectUnauthorized: this.config.postgres.sslRejectUnauthorized }
          : false,
      });
    } catch (error) {
      throw new ConfigurationError(
        `Failed to initialize PostgreSQL persistence: ${String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    const pool = this.pool;
    this.pool = null;
    if (!pool) return;

    try {
      await pool.end();
    } catch (error) {
      throw new ConfigurationError(
        `Failed to close PostgreSQL persistence: ${String(error)}`,
      );
    }
  }

  async query<T extends QueryResultRow>(
    sql: string,
    params: SqlParams = [],
  ): Promise<QueryResult<T>> {
    try {
      const client = this.clientStore.getStore();
      if (client) {
        return await client.query<T>(sql, [...params]);
      }

      return await this.requirePool().query<T>(sql, [...params]);
    } catch (error) {
      throw new PersistenceError(
        "POSTGRES_QUERY_FAILED",
        "PostgreSQL query failed",
        undefined,
        { cause: error },
      );
    }
  }

  async run(sql: string, params: SqlParams = []): Promise<number> {
    const result = await this.query(sql, params);
    return result.rowCount ?? 0;
  }

  async get<T extends QueryResultRow>(
    sql: string,
    params: SqlParams = [],
  ): Promise<T | null> {
    const result = await this.query<T>(sql, params);
    return result.rows[0] ?? null;
  }

  async all<T extends QueryResultRow>(
    sql: string,
    params: SqlParams = [],
  ): Promise<readonly T[]> {
    const result = await this.query<T>(sql, params);
    return result.rows;
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.clientStore.getStore()) {
      return work();
    }

    const client = await this.acquireClient();
    try {
      await client.query("BEGIN");
      const result = await this.clientStore.run(client, work);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        throw new PersistenceError(
          "POSTGRES_TRANSACTION_ROLLBACK_FAILED",
          "PostgreSQL transaction rollback failed",
          undefined,
          { cause: rollbackError },
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }

  private async acquireClient(): Promise<PoolClient> {
    try {
      return await this.requirePool().connect();
    } catch (error) {
      throw new PersistenceError(
        "POSTGRES_CLIENT_ACQUIRE_FAILED",
        "PostgreSQL client could not be acquired",
        undefined,
        { cause: error },
      );
    }
  }

  private requirePool(): Pool {
    if (!this.pool) {
      throw new ConfigurationError("PostgreSQL persistence is not initialized");
    }

    return this.pool;
  }
}
