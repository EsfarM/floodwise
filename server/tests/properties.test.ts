import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { DatabaseClient } from '../src/db/pool.js';
import { createTestContext } from './helpers.js';

describe('Properties CRUD, user isolation, and comparison', () => {
  let db: DatabaseClient | null = null;

  afterEach(async () => {
    if (db) {
      await db.close();
      db = null;
    }
  });

  it('blocks unauthenticated property requests', async () => {
    const ctx = await createTestContext();
    db = ctx.db;

    const res = await request(ctx.app).get('/api/properties');
    expect(res.status).toBe(401);
  });

  it('supports create, update, checklist save, compare, delete, and enforces user isolation', async () => {
    const ctx = await createTestContext();
    db = ctx.db;

    const userA = request.agent(ctx.app);
    const userB = request.agent(ctx.app);

    await userA.post('/api/auth/register').send({
      email: 'owner-a@example.com',
      password: 'PasswordA123!',
      fullName: 'Owner A',
    });

    await userB.post('/api/auth/register').send({
      email: 'owner-b@example.com',
      password: 'PasswordB123!',
      fullName: 'Owner B',
    });

    const createOne = await userA.post('/api/properties').send({
      nickname: 'Coastal Condo',
      address: '100 Ocean Dr, Galveston, TX 77550',
      zipCode: '77550',
      stateCode: 'TX',
      countyName: 'Galveston County',
      latitude: 29.28,
      longitude: -94.82,
      floodZone: 'VE',
      riskLevel: 'high',
      sfha: true,
      bfeFt: 14,
      groundElevationFt: 6.5,
      freeboardFt: -7.5,
      notes: 'Elevated pilings',
    });
    expect(createOne.status).toBe(201);
    const propOneId = createOne.body.property.id;

    const createTwo = await userA.post('/api/properties').send({
      nickname: 'Inland Ranch',
      address: '400 Pine St, Austin, TX 78701',
      zipCode: '78701',
      stateCode: 'TX',
      countyName: 'Travis County',
      latitude: 30.267,
      longitude: -97.743,
      floodZone: 'X',
      riskLevel: 'low',
      sfha: false,
      bfeFt: null,
      groundElevationFt: 489,
      freeboardFt: null,
      notes: 'Minimal risk home',
    });
    expect(createTwo.status).toBe(201);
    const propTwoId = createTwo.body.property.id;

    // User B cannot read, update, delete, or compare User A's properties
    expect((await userB.get(`/api/properties/${propOneId}`)).status).toBe(404);
    expect(
      (await userB.patch(`/api/properties/${propOneId}`).send({ nickname: 'Hijacked' })).status
    ).toBe(404);
    expect((await userB.delete(`/api/properties/${propOneId}`)).status).toBe(404);
    expect(
      (await userB.post('/api/properties/compare').send({ ids: [propOneId, propTwoId] })).status
    ).toBe(404);

    // User A updates notes and checklist state
    const updatedChecklist = createOne.body.property.checklistState.map(
      (item: { id: string; title: string; category: string; completed: boolean }, idx: number) =>
        idx === 0 ? { ...item, completed: true } : item
    );
    const patchRes = await userA.patch(`/api/properties/${propOneId}`).send({
      nickname: 'Galveston Beach Condo',
      notes: 'Updated notes after inspection',
      checklistState: updatedChecklist,
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.property.nickname).toBe('Galveston Beach Condo');
    expect(patchRes.body.property.checklistState[0].completed).toBe(true);

    // User A compares both properties
    const compareRes = await userA
      .post('/api/properties/compare')
      .send({ ids: [propOneId, propTwoId] });
    expect(compareRes.status).toBe(200);
    expect(compareRes.body.comparisons).toHaveLength(2);
    expect(compareRes.body.comparisons[0].insuranceEstimate.annualEstimateMid).toBeGreaterThan(0);
    expect(compareRes.body.comparisons[0].checklistProgress.completed).toBe(1);

    // User A deletes property
    const deleteRes = await userA.delete(`/api/properties/${propOneId}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.deletedId).toBe(propOneId);
  });

  it('rejects invalid property inputs via Zod validation', async () => {
    const ctx = await createTestContext();
    db = ctx.db;
    const agent = request.agent(ctx.app);
    await agent.post('/api/auth/demo');

    const badRes = await agent.post('/api/properties').send({
      nickname: '',
      address: '123 Main St',
      latitude: 145,
      longitude: -95,
      floodZone: 'AE',
      riskLevel: 'high',
      sfha: true,
    });
    expect(badRes.status).toBe(400);
    expect(badRes.body.error).toBe('Validation failed');
  });
});
