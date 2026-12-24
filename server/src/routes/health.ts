import { Router } from 'express';
import type { DatabaseClient } from '../db/pool.js';

export function createHealthRouter(db: DatabaseClient): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    try {
      const ok = await db.healthCheck();
      res.status(ok ? 200 : 503).json({
        status: ok ? 'ok' : 'degraded',
        service: 'floodwise',
        database: ok ? 'connected' : 'unavailable',
        driver: db.driver,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'floodwise',
        database: 'unavailable',
        driver: db.driver,
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}
