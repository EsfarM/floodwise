import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DatabaseClient } from '../db/pool.js';
import { createDefaultInsuranceInputs } from '../db/seed.js';
import { lookupFemaFloodZone } from '../services/femaNfhl.js';
import { reverseGeocode, searchAddresses } from '../services/geocoder.js';
import type { FetchFn } from '../services/http.js';
import { estimateFloodInsurance } from '../services/insuranceEstimator.js';
import { lookupNwsAlerts } from '../services/nwsAlerts.js';
import { lookupOpenFemaData } from '../services/openFema.js';
import { lookupUsgsElevation } from '../services/usgsElevation.js';
import type { RiskAssessment } from '../types.js';

const coordQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  address: z.string().trim().max(300).optional(),
  zip: z.string().trim().max(10).optional(),
  state: z.string().trim().max(4).optional(),
  county: z.string().trim().max(120).optional(),
});

const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2, 'Enter at least 2 characters to search.').max(200),
});

const estimateBodySchema = z.object({
  zoneCode: z.string().trim().min(1).max(16),
  groundElevationFt: z.number().nullable().optional(),
  bfeFt: z.number().nullable().optional(),
  localPolicyBenchmark: z
    .object({
      samplePolicyCount: z.number().int().min(0),
      averageAnnualPremium: z.number().nullable(),
      averageBuildingCoverage: z.number().nullable(),
      averageContentsCoverage: z.number().nullable(),
      scopeLabel: z.string(),
    })
    .nullable()
    .optional(),
  inputs: z.object({
    buildingCoverage: z.number().min(50000).max(250000),
    contentsCoverage: z.number().min(0).max(100000),
    deductible: z.number().min(1250).max(10000),
    firstFloorOffsetFt: z.number().min(-2).max(6),
    foundationType: z.enum(['slab', 'crawlspace', 'elevated']),
    mitigations: z.object({
      engineeredFloodVents: z.boolean(),
      elevateUtilities: z.boolean(),
      increaseDeductibleTo5000: z.boolean(),
      backflowValves: z.boolean(),
    }),
  }),
});

export function createRiskRouter(
  db: DatabaseClient,
  config: AppConfig,
  fetchFn?: FetchFn
): Router {
  const router = Router();

  router.get('/geocode', async (req, res, next) => {
    try {
      const { q } = geocodeQuerySchema.parse(req.query);
      const results = await searchAddresses(db, q, {
        timeoutMs: config.externalApiTimeoutMs,
        userAgent: config.appUserAgent,
        fetchFn,
      });
      res.status(200).json({ results });
    } catch (err) {
      next(err);
    }
  });

  router.get('/reverse', async (req, res, next) => {
    try {
      const { lat, lng } = coordQuerySchema.pick({ lat: true, lng: true }).parse(req.query);
      const result = await reverseGeocode(db, lat, lng, {
        timeoutMs: config.externalApiTimeoutMs,
        userAgent: config.appUserAgent,
        fetchFn,
      });
      res.status(200).json({ result });
    } catch (err) {
      next(err);
    }
  });

  router.get('/lookup', async (req, res, next) => {
    try {
      const query = coordQuerySchema.parse(req.query);
      const { lat, lng } = query;

      const geoPromise =
        query.address && (query.zip || query.state)
          ? Promise.resolve({
              displayName: query.address,
              latitude: lat,
              longitude: lng,
              zipCode: query.zip ?? null,
              stateCode: query.state ? query.state.toUpperCase() : null,
              countyName: query.county ?? null,
              isFallback: false,
            })
          : reverseGeocode(db, lat, lng, {
              timeoutMs: config.externalApiTimeoutMs,
              userAgent: config.appUserAgent,
              fetchFn,
            });

      const [geo, floodZone, weatherAlerts] = await Promise.all([
        geoPromise,
        lookupFemaFloodZone(db, lat, lng, {
          timeoutMs: config.externalApiTimeoutMs,
          fetchFn,
        }),
        lookupNwsAlerts(db, lat, lng, {
          timeoutMs: config.externalApiTimeoutMs,
          userAgent: config.appUserAgent,
          fetchFn,
        }),
      ]);

      const resolvedZip = query.zip ?? geo.zipCode;
      const resolvedState = (query.state ?? geo.stateCode)?.toUpperCase() ?? null;
      const resolvedCounty = query.county ?? geo.countyName;

      const [elevation, openFema] = await Promise.all([
        lookupUsgsElevation(db, lat, lng, floodZone.bfeFt, {
          timeoutMs: config.externalApiTimeoutMs,
          fetchFn,
        }),
        lookupOpenFemaData(
          db,
          {
            zipCode: resolvedZip,
            stateCode: resolvedState,
            countyName: resolvedCounty,
            zoneCode: floodZone.zoneCode,
          },
          {
            timeoutMs: config.externalApiTimeoutMs,
            fetchFn,
          }
        ),
      ]);

      const defaultInsuranceEstimate = estimateFloodInsurance({
        zoneCode: floodZone.zoneCode,
        groundElevationFt: elevation.groundElevationFt,
        bfeFt: floodZone.bfeFt,
        inputs: createDefaultInsuranceInputs(),
        localPolicyBenchmark: openFema.policies,
      });

      const assessment: RiskAssessment = {
        location: {
          latitude: lat,
          longitude: lng,
          address: query.address || geo.displayName,
          zipCode: resolvedZip,
          stateCode: resolvedState,
          countyName: resolvedCounty,
        },
        floodZone,
        elevation,
        openFema,
        weatherAlerts,
        defaultInsuranceEstimate,
        anyFallbackUsed:
          floodZone.isFallback ||
          elevation.isFallback ||
          openFema.isFallback ||
          weatherAlerts.isFallback,
        generatedAt: new Date().toISOString(),
      };

      res.status(200).json(assessment);
    } catch (err) {
      next(err);
    }
  });

  router.post('/estimate', (req, res, next) => {
    try {
      const parsed = estimateBodySchema.parse(req.body);
      const estimate = estimateFloodInsurance({
        zoneCode: parsed.zoneCode,
        groundElevationFt: parsed.groundElevationFt ?? null,
        bfeFt: parsed.bfeFt ?? null,
        inputs: parsed.inputs,
        localPolicyBenchmark: parsed.localPolicyBenchmark ?? null,
      });
      res.status(200).json({ estimate });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
