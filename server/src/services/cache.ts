import type { DatabaseClient } from '../db/pool.js';

export async function getCachedPayload<T>(db: DatabaseClient, cacheKey: string): Promise<T | null> {
  try {
    const result = await db.query<{ payload: T }>(
      `SELECT payload
       FROM risk_cache
       WHERE cache_key = $1 AND expires_at > NOW()`,
      [cacheKey]
    );
    if (result.rows.length === 0) {
      return null;
    }
    return result.rows[0].payload;
  } catch {
    return null;
  }
}

export async function setCachedPayload<T>(
  db: DatabaseClient,
  cacheKey: string,
  source: string,
  payload: T,
  ttlSeconds: number
): Promise<void> {
  try {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
    await db.query(
      `INSERT INTO risk_cache (cache_key, source, payload, expires_at)
       VALUES ($1, $2, $3::jsonb, $4::timestamptz)
       ON CONFLICT (cache_key)
       DO UPDATE SET
         source = EXCLUDED.source,
         payload = EXCLUDED.payload,
         created_at = NOW(),
         expires_at = EXCLUDED.expires_at`,
      [cacheKey, source, JSON.stringify(payload), expiresAt]
    );
  } catch {
    // Cache write errors should never break live lookups.
  }
}

export async function purgeExpiredCache(db: DatabaseClient): Promise<number> {
  const result = await db.query('DELETE FROM risk_cache WHERE expires_at <= NOW()');
  return result.rowCount;
}
