import bcrypt from 'bcryptjs';
import type { DatabaseClient } from './pool.js';
import type { ChecklistItem, InsuranceInputs, RiskLevel } from '../types.js';

export const DEMO_ACCOUNT_EMAIL = 'demo@floodwise.app';
export const DEMO_ACCOUNT_PASSWORD = 'FloodWiseDemo2026!';
export const DEMO_ACCOUNT_NAME = 'Jordan Rivera (Demo Homeowner)';

export function createDefaultChecklist(completedIds: string[] = []): ChecklistItem[] {
  const completedSet = new Set(completedIds);
  const baseItems: Array<Omit<ChecklistItem, 'completed'>> = [
    {
      id: 'elevation-cert',
      title: 'Obtain or locate an official Elevation Certificate for your home',
      category: 'insurance',
    },
    {
      id: 'compare-nfip-private',
      title: 'Compare NFIP quotes with private flood insurance options',
      category: 'insurance',
    },
    {
      id: 'home-inventory',
      title: 'Photograph rooms, appliances, and valuables for claims documentation',
      category: 'before',
    },
    {
      id: 'flood-vents',
      title: 'Inspect crawlspace or foundation flood vents for debris and clearance',
      category: 'mitigation',
    },
    {
      id: 'elevate-utilities',
      title: 'Confirm HVAC condenser, water heater, and electrical panel height relative to BFE',
      category: 'mitigation',
    },
    {
      id: 'sump-battery',
      title: 'Test sump pump and verify battery backup before peak storm season',
      category: 'mitigation',
    },
    {
      id: 'evacuation-kit',
      title: 'Pack waterproof go-bag with copies of policies, IDs, and 72-hour supplies',
      category: 'emergency',
    },
    {
      id: 'nws-alerts',
      title: 'Enable Wireless Emergency Alerts and local flood watch notifications',
      category: 'emergency',
    },
  ];

  return baseItems.map((item) => ({
    ...item,
    completed: completedSet.has(item.id),
  }));
}

export function createDefaultInsuranceInputs(
  overrides: Partial<InsuranceInputs> = {}
): InsuranceInputs {
  return {
    buildingCoverage: 250000,
    contentsCoverage: 60000,
    deductible: 2000,
    firstFloorOffsetFt: 1,
    foundationType: 'slab',
    mitigations: {
      engineeredFloodVents: false,
      elevateUtilities: false,
      increaseDeductibleTo5000: false,
      backflowValves: false,
    },
    ...overrides,
  };
}

interface SeedPropertySpec {
  nickname: string;
  address: string;
  zipCode: string;
  stateCode: string;
  countyName: string;
  latitude: number;
  longitude: number;
  floodZone: string;
  riskLevel: RiskLevel;
  sfha: boolean;
  bfeFt: number | null;
  groundElevationFt: number;
  freeboardFt: number | null;
  notes: string;
  insuranceInputs: InsuranceInputs;
  completedChecklistIds: string[];
}

const DEMO_PROPERTIES: SeedPropertySpec[] = [
  {
    nickname: 'Coastal Beach Cottage',
    address: '3912 Seawall Blvd, Galveston, TX 77550',
    zipCode: '77550',
    stateCode: 'TX',
    countyName: 'Galveston County',
    latitude: 29.269,
    longitude: -94.826,
    floodZone: 'AE',
    riskLevel: 'high',
    sfha: true,
    bfeFt: 11.0,
    groundElevationFt: 6.8,
    freeboardFt: -4.2,
    notes:
      'Elevated coastal cottage on timber pilings near Seawall Blvd. Breakaway ground-level enclosure requires regular post-storm inspection.',
    insuranceInputs: createDefaultInsuranceInputs({
      buildingCoverage: 250000,
      contentsCoverage: 75000,
      deductible: 5000,
      firstFloorOffsetFt: 5,
      foundationType: 'elevated',
      mitigations: {
        engineeredFloodVents: true,
        elevateUtilities: true,
        increaseDeductibleTo5000: true,
        backflowValves: false,
      },
    }),
    completedChecklistIds: ['elevation-cert', 'home-inventory', 'elevate-utilities', 'nws-alerts'],
  },
  {
    nickname: 'Bayou Primary Home',
    address: '4910 Beechnut St, Houston, TX 77096',
    zipCode: '77096',
    stateCode: 'TX',
    countyName: 'Harris County',
    latitude: 29.6875,
    longitude: -95.4694,
    floodZone: 'AE',
    riskLevel: 'high',
    sfha: true,
    bfeFt: 56.0,
    groundElevationFt: 54.5,
    freeboardFt: -1.5,
    notes:
      'Primary family residence near Brays Bayou in Meyerland. Evaluating backflow preventers and raising the HVAC pad before hurricane season.',
    insuranceInputs: createDefaultInsuranceInputs({
      buildingCoverage: 250000,
      contentsCoverage: 80000,
      deductible: 2000,
      firstFloorOffsetFt: 1.5,
      foundationType: 'slab',
    }),
    completedChecklistIds: ['home-inventory', 'compare-nfip-private', 'nws-alerts'],
  },
  {
    nickname: 'Bayshore Waterfront Home',
    address: '515 S Harbour Island Blvd, Tampa, FL 33602',
    zipCode: '33602',
    stateCode: 'FL',
    countyName: 'Hillsborough County',
    latitude: 27.944,
    longitude: -82.459,
    floodZone: 'AE',
    riskLevel: 'high',
    sfha: true,
    bfeFt: 12.0,
    groundElevationFt: 8.6,
    freeboardFt: -3.4,
    notes:
      'Coastal floodplain residence on Tampa Bay with studied 12.0 ft Base Flood Elevation. Reviewing engineered flood vent retrofits.',
    insuranceInputs: createDefaultInsuranceInputs({
      buildingCoverage: 225000,
      contentsCoverage: 50000,
      deductible: 2000,
      firstFloorOffsetFt: 3.5,
      foundationType: 'crawlspace',
      mitigations: {
        engineeredFloodVents: false,
        elevateUtilities: true,
        increaseDeductibleTo5000: false,
        backflowValves: true,
      },
    }),
    completedChecklistIds: ['elevation-cert', 'elevate-utilities', 'evacuation-kit'],
  },
  {
    nickname: 'Lakeview Suburban Duplex',
    address: '6240 Press Dr, New Orleans, LA 70126',
    zipCode: '70126',
    stateCode: 'LA',
    countyName: 'Orleans Parish',
    latitude: 30.032,
    longitude: -90.02,
    floodZone: 'X500',
    riskLevel: 'moderate',
    sfha: false,
    bfeFt: null,
    groundElevationFt: 3.4,
    freeboardFt: null,
    notes:
      'Shaded Zone X (0.2% annual chance). Lender does not require flood insurance, but carrying voluntary coverage due to regional storm surge history.',
    insuranceInputs: createDefaultInsuranceInputs({
      buildingCoverage: 200000,
      contentsCoverage: 50000,
      deductible: 2000,
      firstFloorOffsetFt: 2,
      foundationType: 'crawlspace',
    }),
    completedChecklistIds: ['home-inventory', 'nws-alerts'],
  },
  {
    nickname: 'Foothills Mountain Retreat',
    address: '1425 Vine St, Denver, CO 80206',
    zipCode: '80206',
    stateCode: 'CO',
    countyName: 'Denver County',
    latitude: 39.7392,
    longitude: -104.9619,
    floodZone: 'X',
    riskLevel: 'low',
    sfha: false,
    bfeFt: null,
    groundElevationFt: 5286.4,
    freeboardFt: null,
    notes:
      'Minimal flood hazard Zone X benchmark property used to compare coastal and inland insurance costs.',
    insuranceInputs: createDefaultInsuranceInputs({
      buildingCoverage: 175000,
      contentsCoverage: 40000,
      deductible: 1250,
      firstFloorOffsetFt: 2,
      foundationType: 'crawlspace',
    }),
    completedChecklistIds: ['home-inventory'],
  },
];

export async function seedDemoAccount(db: DatabaseClient): Promise<number> {
  const existing = await db.query<{ id: number }>(
    'SELECT id FROM users WHERE email = $1',
    [DEMO_ACCOUNT_EMAIL]
  );

  let demoUserId: number;
  if (existing.rows.length > 0) {
    demoUserId = existing.rows[0].id;
  } else {
    const passwordHash = await bcrypt.hash(DEMO_ACCOUNT_PASSWORD, 10);
    const inserted = await db.query<{ id: number }>(
      `INSERT INTO users (email, password_hash, full_name, is_demo)
       VALUES ($1, $2, $3, TRUE)
       RETURNING id`,
      [DEMO_ACCOUNT_EMAIL, passwordHash, DEMO_ACCOUNT_NAME]
    );
    demoUserId = inserted.rows[0].id;
  }

  const propCountRes = await db.query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM properties WHERE user_id = $1',
    [demoUserId]
  );
  const existingCount = Number.parseInt(propCountRes.rows[0]?.count ?? '0', 10);

  if (existingCount === 0) {
    for (const prop of DEMO_PROPERTIES) {
      await db.query(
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
        )`,
        [
          demoUserId,
          prop.nickname,
          prop.address,
          prop.zipCode,
          prop.stateCode,
          prop.countyName,
          prop.latitude,
          prop.longitude,
          prop.floodZone,
          prop.riskLevel,
          prop.sfha,
          prop.bfeFt,
          prop.groundElevationFt,
          prop.freeboardFt,
          prop.notes,
          JSON.stringify(prop.insuranceInputs),
          JSON.stringify(createDefaultChecklist(prop.completedChecklistIds)),
        ]
      );
    }
  }

  return demoUserId;
}
