import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { DatabaseClient } from '../src/db/pool.js';
import { createTestContext } from './helpers.js';

describe('External federal API orchestration, PostgreSQL caching, and fallbacks', () => {
  let db: DatabaseClient | null = null;

  afterEach(async () => {
    if (db) {
      await db.close();
      db = null;
    }
  });

  it('fetches live FEMA, USGS, OpenFEMA, and NWS data then serves repeat lookups from PostgreSQL cache', async () => {
    const ctx = await createTestContext();
    db = ctx.db;

    const first = await request(ctx.app).get('/api/risk/lookup').query({
      lat: 29.7589,
      lng: -95.4613,
    });

    expect(first.status).toBe(200);
    expect(first.body.anyFallbackUsed).toBe(false);
    expect(first.body.floodZone.zoneCode).toBe('AE');
    expect(first.body.floodZone.sfha).toBe(true);
    expect(first.body.floodZone.dataSource).toBe('live');
    expect(first.body.elevation.groundElevationFt).toBe(10.5);
    expect(first.body.elevation.freeboardFt).toBe(-1.5);
    expect(first.body.openFema.policies.samplePolicyCount).toBe(5);
    expect(first.body.openFema.claims.historicalClaimCount).toBe(2);
    expect(first.body.openFema.disasters).toHaveLength(1);
    expect(first.body.weatherAlerts.hasFloodAlert).toBe(true);
    expect(first.body.weatherAlerts.alerts[0].event).toBe('Flood Advisory');

    const initialCalls = { ...ctx.callCounts };
    expect(initialCalls.fema).toBeGreaterThan(0);
    expect(initialCalls.usgs).toBe(1);
    expect(initialCalls.openfemaPolicies).toBe(1);
    expect(initialCalls.nws).toBe(1);

    // Repeat lookup should hit risk_cache without hitting external APIs again
    const second = await request(ctx.app).get('/api/risk/lookup').query({
      lat: 29.7589,
      lng: -95.4613,
    });

    expect(second.status).toBe(200);
    expect(second.body.floodZone.dataSource).toBe('cached');
    expect(second.body.elevation.dataSource).toBe('cached');
    expect(second.body.openFema.dataSource).toBe('cached');
    expect(second.body.weatherAlerts.dataSource).toBe('cached');
    expect(ctx.callCounts.fema).toBe(initialCalls.fema);
    expect(ctx.callCounts.usgs).toBe(initialCalls.usgs);
    expect(ctx.callCounts.openfemaPolicies).toBe(initialCalls.openfemaPolicies);
    expect(ctx.callCounts.nws).toBe(initialCalls.nws);
  });

  it('returns clearly badged deterministic fallback data when upstream APIs fail', async () => {
    const ctx = await createTestContext({ failExternalApis: true });
    db = ctx.db;

    const res = await request(ctx.app).get('/api/risk/lookup').query({
      lat: 29.2794,
      lng: -94.826,
    });

    expect(res.status).toBe(200);
    expect(res.body.anyFallbackUsed).toBe(true);
    expect(res.body.floodZone.isFallback).toBe(true);
    expect(res.body.floodZone.sourceLabel).toContain('Estimated / Fallback Data');
    expect(res.body.elevation.isFallback).toBe(true);
    expect(res.body.elevation.sourceLabel).toContain('Estimated / Fallback Data');
    expect(res.body.openFema.isFallback).toBe(true);
    expect(res.body.openFema.sourceLabel).toContain('Estimated / Fallback Data');
    expect(res.body.weatherAlerts.isFallback).toBe(true);
    expect(res.body.defaultInsuranceEstimate.annualEstimateMid).toBeGreaterThan(0);
  });

  it('supports address geocoding and direct lat,lng coordinate entry', async () => {
    const ctx = await createTestContext();
    db = ctx.db;

    const coordRes = await request(ctx.app)
      .get('/api/risk/geocode')
      .query({ q: '29.7589, -95.4613' });
    expect(coordRes.status).toBe(200);
    expect(coordRes.body.results[0].latitude).toBeCloseTo(29.7589, 3);
    expect(coordRes.body.results[0].longitude).toBeCloseTo(-95.4613, 3);

    const addrRes = await request(ctx.app).get('/api/risk/geocode').query({ q: 'Houston TX' });
    expect(addrRes.status).toBe(200);
    expect(addrRes.body.results[0].zipCode).toBe('77056');
  });

  it('reports healthy database status on /api/health', async () => {
    const ctx = await createTestContext();
    db = ctx.db;

    const res = await request(ctx.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });
});
