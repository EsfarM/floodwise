import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { DatabaseClient } from '../src/db/pool.js';
import { DEMO_ACCOUNT_EMAIL } from '../src/db/seed.js';
import { createTestContext } from './helpers.js';

describe('Auth routes and session cookies', () => {
  let db: DatabaseClient | null = null;

  afterEach(async () => {
    if (db) {
      await db.close();
      db = null;
    }
  });

  it('registers a homeowner, sets an HttpOnly cookie, and supports login/logout', async () => {
    const ctx = await createTestContext();
    db = ctx.db;
    const agent = request.agent(ctx.app);

    const registerRes = await agent.post('/api/auth/register').send({
      email: 'alex@example.com',
      password: 'SecurePassword123!',
      fullName: 'Alex Morgan',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user.email).toBe('alex@example.com');
    expect(registerRes.body.user.isDemo).toBe(false);
    const setCookieHeader = registerRes.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookieHeader?.some((cookie) => cookie.includes('HttpOnly'))).toBe(true);

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('alex@example.com');

    // Duplicate email rejected
    const dupRes = await request(ctx.app).post('/api/auth/register').send({
      email: 'alex@example.com',
      password: 'AnotherPassword123!',
      fullName: 'Alex Duplicate',
    });
    expect(dupRes.status).toBe(409);

    // Logout clears session
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);
    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.body.user).toBeNull();

    // Wrong password rejected
    const badLogin = await agent.post('/api/auth/login').send({
      email: 'alex@example.com',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    // Correct password succeeds
    const goodLogin = await agent.post('/api/auth/login').send({
      email: 'alex@example.com',
      password: 'SecurePassword123!',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.user.fullName).toBe('Alex Morgan');
  });

  it('validates registration payload with Zod', async () => {
    const ctx = await createTestContext();
    db = ctx.db;

    const res = await request(ctx.app).post('/api/auth/register').send({
      email: 'not-an-email',
      password: 'short',
      fullName: 'A',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details.length).toBeGreaterThanOrEqual(2);
  });

  it('logs straight into the seeded demo homeowner account with 5 saved properties', async () => {
    const ctx = await createTestContext();
    db = ctx.db;
    const agent = request.agent(ctx.app);

    const demoRes = await agent.post('/api/auth/demo');
    expect(demoRes.status).toBe(200);
    expect(demoRes.body.user.email).toBe(DEMO_ACCOUNT_EMAIL);
    expect(demoRes.body.user.isDemo).toBe(true);

    const propsRes = await agent.get('/api/properties');
    expect(propsRes.status).toBe(200);
    expect(propsRes.body.properties).toHaveLength(5);

    const riskLevels = new Set(
      propsRes.body.properties.map((p: { riskLevel: string }) => p.riskLevel)
    );
    expect(riskLevels.has('high')).toBe(true);
    expect(riskLevels.has('moderate')).toBe(true);
    expect(riskLevels.has('low')).toBe(true);
  });
});
