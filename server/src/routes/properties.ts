import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DatabaseClient } from '../db/pool.js';
import { createDefaultChecklist, createDefaultInsuranceInputs } from '../db/seed.js';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import type { FetchFn } from '../services/http.js';
import { estimateFloodInsurance } from '../services/insuranceEstimator.js';
import { lookupOpenFemaData } from '../services/openFema.js';
import type { ChecklistItem, InsuranceInputs, RiskLevel, SavedProperty } from '../types.js';

const insuranceInputsSchema = z.object({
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
});

const checklistItemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(240),
  category: z.enum(['before', 'insurance', 'mitigation', 'emergency']),
  completed: z.boolean(),
});

const createPropertySchema = z.object({
  nickname: z.string().trim().min(1, 'Property nickname is required.').max(120),
  address: z.string().trim().min(1, 'Address is required.').max(300),
  zipCode: z.string().trim().max(10).nullable().optional(),
  stateCode: z.string().trim().max(4).nullable().optional(),
  countyName: z.string().trim().max(120).nullable().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  floodZone: z.string().trim().min(1).max(16),
  riskLevel: z.enum(['high', 'moderate', 'low', 'undetermined']),
  sfha: z.boolean(),
  bfeFt: z.number().nullable().optional(),
  groundElevationFt: z.number().nullable().optional(),
  freeboardFt: z.number().nullable().optional(),
  notes: z.string().max(1500).optional().default(''),
  insuranceInputs: insuranceInputsSchema.optional(),
  checklistState: z.array(checklistItemSchema).max(30).optional(),
});

const updatePropertySchema = z.object({
  nickname: z.string().trim().min(1).max(120).optional(),
  notes: z.string().max(1500).optional(),
  insuranceInputs: insuranceInputsSchema.optional(),
  checklistState: z.array(checklistItemSchema).max(30).optional(),
});

const compareSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(2, 'Select at least 2 saved properties to compare.')
    .max(3, 'You can compare up to 3 properties at a time.'),
});

interface PropertyRow {
  id: number;
  user_id: number;
  nickname: string;
  address: string;
  zip_code: string | null;
  state_code: string | null;
  county_name: string | null;
  latitude: number;
  longitude: number;
  flood_zone: string;
  risk_level: RiskLevel;
  sfha: boolean;
  bfe_ft: number | null;
  ground_elevation_ft: number | null;
  freeboard_ft: number | null;
  notes: string;
  insurance_inputs: InsuranceInputs;
  checklist_state: ChecklistItem[];
  created_at: Date | string;
  updated_at: Date | string;
}

function mapPropertyRow(row: PropertyRow): SavedProperty {
  return {
    id: row.id,
    userId: row.user_id,
    nickname: row.nickname,
    address: row.address,
    zipCode: row.zip_code,
    stateCode: row.state_code,
    countyName: row.county_name,
    latitude: row.latitude,
    longitude: row.longitude,
    floodZone: row.flood_zone,
    riskLevel: row.risk_level,
    sfha: row.sfha,
    bfeFt: row.bfe_ft,
    groundElevationFt: row.ground_elevation_ft,
    freeboardFt: row.freeboard_ft,
    notes: row.notes,
    insuranceInputs:
      row.insurance_inputs && Object.keys(row.insurance_inputs).length > 0
        ? row.insurance_inputs
        : createDefaultInsuranceInputs(),
    checklistState:
      Array.isArray(row.checklist_state) && row.checklist_state.length > 0
        ? row.checklist_state
        : createDefaultChecklist(),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function parseIdParam(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new AppError('Invalid property ID.', 400);
  }
  return parsed;
}

export function createPropertiesRouter(
  db: DatabaseClient,
  config: AppConfig,
  fetchFn?: FetchFn
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(db, config);

  router.use(requireAuth);

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const result = await db.query<PropertyRow>(
        `SELECT * FROM properties
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC`,
        [userId]
      );
      res.status(200).json({ properties: result.rows.map(mapPropertyRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const parsed = createPropertySchema.parse(req.body);
      const insuranceInputs = parsed.insuranceInputs ?? createDefaultInsuranceInputs();
      const checklistState = parsed.checklistState ?? createDefaultChecklist();

      const inserted = await db.query<PropertyRow>(
        `INSERT INTO properties (
          user_id, nickname, address, zip_code, state_code, county_name,
          latitude, longitude, flood_zone, risk_level, sfha,
          bfe_ft, ground_elevation_ft, freeboard_ft, notes,
          insurance_inputs, checklist_state
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11,
          $12, $13, $14, $15,
          $16::jsonb, $17::jsonb
        )
        RETURNING *`,
        [
          userId,
          parsed.nickname,
          parsed.address,
          parsed.zipCode ?? null,
          parsed.stateCode ? parsed.stateCode.toUpperCase() : null,
          parsed.countyName ?? null,
          parsed.latitude,
          parsed.longitude,
          parsed.floodZone.toUpperCase(),
          parsed.riskLevel,
          parsed.sfha,
          parsed.bfeFt ?? null,
          parsed.groundElevationFt ?? null,
          parsed.freeboardFt ?? null,
          parsed.notes ?? '',
          JSON.stringify(insuranceInputs),
          JSON.stringify(checklistState),
        ]
      );

      res.status(201).json({ property: mapPropertyRow(inserted.rows[0]) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/compare', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const { ids } = compareSchema.parse(req.body);
      const uniqueIds = Array.from(new Set(ids));

      const placeholders = uniqueIds.map((_, idx) => `$${idx + 2}`).join(', ');
      const result = await db.query<PropertyRow>(
        `SELECT * FROM properties
         WHERE user_id = $1 AND id IN (${placeholders})`,
        [userId, ...uniqueIds]
      );

      if (result.rows.length < 2) {
        throw new AppError('Could not find at least 2 owned properties to compare.', 404);
      }

      const byId = new Map(result.rows.map((row) => [row.id, mapPropertyRow(row)]));
      const ordered = uniqueIds
        .map((id) => byId.get(id))
        .filter((item): item is SavedProperty => Boolean(item));

      const comparisons = await Promise.all(
        ordered.map(async (property) => {
          const openFema = await lookupOpenFemaData(
            db,
            {
              zipCode: property.zipCode,
              stateCode: property.stateCode,
              countyName: property.countyName,
              zoneCode: property.floodZone,
            },
            {
              timeoutMs: config.externalApiTimeoutMs,
              fetchFn,
            }
          );

          const insuranceEstimate = estimateFloodInsurance({
            zoneCode: property.floodZone,
            groundElevationFt: property.groundElevationFt,
            bfeFt: property.bfeFt,
            inputs: property.insuranceInputs,
            localPolicyBenchmark: openFema.policies,
          });

          const completedCount = property.checklistState.filter((item) => item.completed).length;

          return {
            property,
            insuranceEstimate,
            localClaims: openFema.claims,
            dataSource: openFema.dataSource,
            isFallback: openFema.isFallback,
            checklistProgress: {
              completed: completedCount,
              total: property.checklistState.length,
            },
          };
        })
      );

      res.status(200).json({ comparisons });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const propertyId = parseIdParam(req.params.id);

      const result = await db.query<PropertyRow>(
        'SELECT * FROM properties WHERE id = $1 AND user_id = $2',
        [propertyId, userId]
      );

      if (result.rows.length === 0) {
        throw new AppError('Saved property not found.', 404);
      }

      res.status(200).json({ property: mapPropertyRow(result.rows[0]) });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const propertyId = parseIdParam(req.params.id);
      const parsed = updatePropertySchema.parse(req.body);

      const existingRes = await db.query<PropertyRow>(
        'SELECT * FROM properties WHERE id = $1 AND user_id = $2',
        [propertyId, userId]
      );

      if (existingRes.rows.length === 0) {
        throw new AppError('Saved property not found.', 404);
      }

      const current = mapPropertyRow(existingRes.rows[0]);
      const nextNickname = parsed.nickname ?? current.nickname;
      const nextNotes = parsed.notes ?? current.notes;
      const nextInsuranceInputs = parsed.insuranceInputs ?? current.insuranceInputs;
      const nextChecklistState = parsed.checklistState ?? current.checklistState;

      const updated = await db.query<PropertyRow>(
        `UPDATE properties
         SET nickname = $1,
             notes = $2,
             insurance_inputs = $3::jsonb,
             checklist_state = $4::jsonb,
             updated_at = NOW()
         WHERE id = $5 AND user_id = $6
         RETURNING *`,
        [
          nextNickname,
          nextNotes,
          JSON.stringify(nextInsuranceInputs),
          JSON.stringify(nextChecklistState),
          propertyId,
          userId,
        ]
      );

      res.status(200).json({ property: mapPropertyRow(updated.rows[0]) });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.id;
      const propertyId = parseIdParam(req.params.id);

      const result = await db.query<{ id: number }>(
        'DELETE FROM properties WHERE id = $1 AND user_id = $2 RETURNING id',
        [propertyId, userId]
      );

      if (result.rows.length === 0) {
        throw new AppError('Saved property not found.', 404);
      }

      res.status(200).json({ deletedId: propertyId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
