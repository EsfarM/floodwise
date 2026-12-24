import 'dotenv/config';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  clientOrigin: string;
  jwtSecret: string;
  cookieSecure: boolean;
  databaseUrl?: string;
  instanceConnectionName?: string;
  dbUser?: string;
  dbPassword?: string;
  dbName?: string;
  externalApiTimeoutMs: number;
  appUserAgent: string;
}

export function loadConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const port = Number.parseInt(process.env.PORT ?? '8080', 10);
  const externalApiTimeoutMs = Number.parseInt(process.env.EXTERNAL_API_TIMEOUT_MS ?? '6500', 10);

  return {
    nodeEnv,
    port: Number.isNaN(port) ? 8080 : port,
    clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    jwtSecret: process.env.JWT_SECRET ?? 'floodwise-dev-only-jwt-secret-change-me',
    cookieSecure:
      process.env.COOKIE_SECURE !== undefined
        ? process.env.COOKIE_SECURE === 'true'
        : nodeEnv === 'production',
    databaseUrl: process.env.DATABASE_URL,
    instanceConnectionName: process.env.INSTANCE_CONNECTION_NAME,
    dbUser: process.env.DB_USER,
    dbPassword: process.env.DB_PASSWORD,
    dbName: process.env.DB_NAME,
    externalApiTimeoutMs: Number.isNaN(externalApiTimeoutMs) ? 6500 : externalApiTimeoutMs,
    appUserAgent:
      process.env.APP_USER_AGENT ?? 'FloodWise/1.0 (https://github.com/EsfarM/floodwise)',
  };
}
