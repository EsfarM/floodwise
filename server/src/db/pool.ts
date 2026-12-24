import { Pool, type PoolConfig, type QueryResultRow } from 'pg';
import type { AppConfig } from '../config.js';

export interface QueryResult<T extends QueryResultRow = QueryResultRow> {
  rows: T[];
  rowCount: number;
}

export interface DatabaseClient {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
  healthCheck(): Promise<boolean>;
  close(): Promise<void>;
  driver: 'pg' | 'pglite';
}

interface PGliteLike {
  query<T>(text: string, params?: unknown[]): Promise<{ rows: T[]; affectedRows?: number }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}

export async function createDatabaseClient(config: AppConfig): Promise<DatabaseClient> {
  if (config.databaseUrl && config.databaseUrl.startsWith('pglite://')) {
    const target = config.databaseUrl.slice('pglite://'.length);
    const { PGlite } = await import('@electric-sql/pglite');
    const instance: PGliteLike =
      !target || target === 'memory' ? new PGlite() : new PGlite(target);

    return {
      driver: 'pglite',
      async query<T extends QueryResultRow = QueryResultRow>(
        text: string,
        params: unknown[] = []
      ): Promise<QueryResult<T>> {
        const result = await instance.query<T>(text, params);
        return {
          rows: result.rows,
          rowCount: result.affectedRows ?? result.rows.length,
        };
      },
      async exec(sql: string): Promise<void> {
        await instance.exec(sql);
      },
      async healthCheck(): Promise<boolean> {
        const res = await instance.query<{ ok: number }>('SELECT 1 AS ok');
        return res.rows[0]?.ok === 1;
      },
      async close(): Promise<void> {
        await instance.close();
      },
    };
  }

  const poolConfig: PoolConfig = {};

  if (config.databaseUrl) {
    poolConfig.connectionString = config.databaseUrl;
    if (
      config.databaseUrl.includes('sslmode=require') ||
      config.databaseUrl.includes('neon.tech') ||
      config.databaseUrl.includes('supabase.co')
    ) {
      poolConfig.ssl = { rejectUnauthorized: false };
    }
  } else if (config.instanceConnectionName) {
    poolConfig.host = `/cloudsql/${config.instanceConnectionName}`;
    poolConfig.user = config.dbUser ?? 'floodwise';
    poolConfig.password = config.dbPassword;
    poolConfig.database = config.dbName ?? 'floodwise';
  } else {
    poolConfig.connectionString = 'postgresql://floodwise:floodwise@localhost:5432/floodwise';
  }

  poolConfig.max = 10;
  poolConfig.idleTimeoutMillis = 30000;
  poolConfig.connectionTimeoutMillis = 5000;

  const pool = new Pool(poolConfig);

  return {
    driver: 'pg',
    async query<T extends QueryResultRow = QueryResultRow>(
      text: string,
      params: unknown[] = []
    ): Promise<QueryResult<T>> {
      const result = await pool.query<T>(text, params);
      return {
        rows: result.rows,
        rowCount: result.rowCount ?? result.rows.length,
      };
    },
    async exec(sql: string): Promise<void> {
      await pool.query(sql);
    },
    async healthCheck(): Promise<boolean> {
      const res = await pool.query<{ ok: number }>('SELECT 1 AS ok');
      return res.rows[0]?.ok === 1;
    },
    async close(): Promise<void> {
      await pool.end();
    },
  };
}
