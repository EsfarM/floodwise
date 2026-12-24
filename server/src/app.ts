import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config.js';
import type { DatabaseClient } from './db/pool.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { createAuthRouter } from './routes/auth.js';
import { createHealthRouter } from './routes/health.js';
import { createPropertiesRouter } from './routes/properties.js';
import { createRiskRouter } from './routes/risk.js';
import type { FetchFn } from './services/http.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CreateAppOptions {
  db: DatabaseClient;
  config: AppConfig;
  fetchFn?: FetchFn;
  disableRateLimit?: boolean;
}

export function createApp({
  db,
  config,
  fetchFn,
  disableRateLimit = false,
}: CreateAppOptions): Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: [
            "'self'",
            'data:',
            'blob:',
            'https://*.tile.openstreetmap.org',
            'https://*.basemaps.cartocdn.com',
            'https://server.arcgisonline.com',
            'https://hazards.fema.gov',
          ],
          connectSrc: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  if (config.nodeEnv !== 'production') {
    app.use(
      cors({
        origin: config.clientOrigin,
        credentials: true,
      })
    );
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const authRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 40,
    disabled: disableRateLimit,
  });

  const riskRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 60,
    disabled: disableRateLimit,
  });

  app.use('/api/health', createHealthRouter(db));
  app.use('/api/auth', authRateLimiter, createAuthRouter(db, config));
  app.use('/api/risk', riskRateLimiter, createRiskRouter(db, config, fetchFn));
  app.use('/api/properties', createPropertiesRouter(db, config, fetchFn));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Serve compiled React SPA bundle when available (Cloud Run / Docker production mode).
  const candidateDistPaths = [
    path.resolve(__dirname, '../../client/dist'),
    path.resolve(__dirname, '../../../client/dist'),
    '/app/client/dist',
  ];
  const clientDistPath = candidateDistPaths.find((candidate) =>
    fs.existsSync(path.join(candidate, 'index.html'))
  );

  if (clientDistPath) {
    app.use(
      express.static(clientDistPath, {
        maxAge: '1h',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
