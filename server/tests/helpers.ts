import type { Express } from 'express';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config.js';
import { runMigrations } from '../src/db/migrate.js';
import { createDatabaseClient, type DatabaseClient } from '../src/db/pool.js';
import { seedDemoAccount } from '../src/db/seed.js';
import type { FetchFn } from '../src/services/http.js';

export function createTestConfig(): AppConfig {
  return {
    nodeEnv: 'test',
    port: 0,
    clientOrigin: 'http://localhost:5173',
    jwtSecret: 'test-jwt-secret-floodwise-unit-tests',
    cookieSecure: false,
    databaseUrl: 'pglite://memory',
    externalApiTimeoutMs: 2500,
    appUserAgent: 'FloodWise-Test/1.0',
  };
}

export function createMockFetch(options: { failAll?: boolean } = {}): {
  fetchFn: FetchFn;
  callCounts: Record<string, number>;
} {
  const callCounts: Record<string, number> = {
    fema: 0,
    usgs: 0,
    openfemaPolicies: 0,
    openfemaClaims: 0,
    openfemaDisasters: 0,
    nws: 0,
    nominatim: 0,
  };

  const jsonResponse = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const fetchFn: FetchFn = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (options.failAll) {
      throw new Error(`Simulated upstream timeout for ${url}`);
    }

    if (url.includes('hazards.fema.gov')) {
      callCounts.fema += 1;
      if (url.includes('/28/query')) {
        return jsonResponse({
          features: [
            {
              attributes: {
                FLD_ZONE: 'AE',
                ZONE_SUBTY: 'FLOODWAY FRINGE',
                SFHA_TF: 'T',
                STATIC_BFE: 12.0,
                V_DATUM: 'NAVD88',
              },
            },
          ],
        });
      }
      return jsonResponse({
        features: [
          {
            attributes: {
              FIRM_PAN: '48201C0695M',
              EFF_DATE: 1588291200000,
            },
          },
        ],
      });
    }

    if (url.includes('epqs.nationalmap.gov')) {
      callCounts.usgs += 1;
      return jsonResponse({ value: 10.5 });
    }

    if (url.includes('NfipPolicies')) {
      callCounts.openfemaPolicies += 1;
      return jsonResponse({
        NfipPolicies: [
          { policyCost: 1800, totalBuildingInsuranceCoverage: 250000, totalContentsInsuranceCoverage: 60000 },
          { policyCost: 2100, totalBuildingInsuranceCoverage: 250000, totalContentsInsuranceCoverage: 75000 },
          { policyCost: 1950, totalBuildingInsuranceCoverage: 225000, totalContentsInsuranceCoverage: 50000 },
          { policyCost: 2250, totalBuildingInsuranceCoverage: 250000, totalContentsInsuranceCoverage: 80000 },
          { policyCost: 1900, totalBuildingInsuranceCoverage: 250000, totalContentsInsuranceCoverage: 60000 },
        ],
      });
    }

    if (url.includes('NfipClaims')) {
      callCounts.openfemaClaims += 1;
      return jsonResponse({
        NfipClaims: [
          { yearOfLoss: 2024, amountPaidOnBuildingClaim: 42000, amountPaidOnContentsClaim: 10000 },
          { yearOfLoss: 2021, amountPaidOnBuildingClaim: 58000, amountPaidOnContentsClaim: 14000 },
        ],
      });
    }

    if (url.includes('DisasterDeclarationsSummaries')) {
      callCounts.openfemaDisasters += 1;
      return jsonResponse({
        DisasterDeclarationsSummaries: [
          {
            disasterNumber: 4798,
            declarationTitle: 'Hurricane Beryl Flooding',
            incidentType: 'Hurricane',
            declarationDate: '2024-07-09T00:00:00.000Z',
            designatedArea: 'Harris (County)',
            state: 'TX',
          },
        ],
      });
    }

    if (url.includes('api.weather.gov')) {
      callCounts.nws += 1;
      return jsonResponse({
        features: [
          {
            id: 'alert-1',
            properties: {
              id: 'alert-1',
              event: 'Flood Advisory',
              severity: 'Moderate',
              urgency: 'Expected',
              headline: 'Flood Advisory issued for Harris County',
              description: 'Minor urban and small stream flooding expected.',
              instruction: 'Turn around, do not drown.',
              effective: '2026-06-01T12:00:00Z',
              expires: '2026-06-01T18:00:00Z',
            },
          },
        ],
      });
    }

    if (url.includes('nominatim.openstreetmap.org/reverse')) {
      callCounts.nominatim += 1;
      return jsonResponse({
        display_name: '5120 Briar Hollow Ln, Houston, Harris County, Texas 77056',
        lat: '29.7589',
        lon: '-95.4613',
        address: {
          postcode: '77056',
          state: 'Texas',
          county: 'Harris County',
          'ISO3166-2-lvl4': 'US-TX',
        },
      });
    }

    if (url.includes('nominatim.openstreetmap.org/search')) {
      callCounts.nominatim += 1;
      return jsonResponse([
        {
          display_name: 'Houston, Harris County, Texas 77056',
          lat: '29.7589',
          lon: '-95.4613',
          address: {
            postcode: '77056',
            state: 'Texas',
            county: 'Harris County',
            'ISO3166-2-lvl4': 'US-TX',
          },
        },
      ]);
    }

    return jsonResponse({}, 404);
  };

  return { fetchFn, callCounts };
}

export async function createTestContext(options: { failExternalApis?: boolean } = {}): Promise<{
  app: Express;
  db: DatabaseClient;
  callCounts: Record<string, number>;
}> {
  const config = createTestConfig();
  const db = await createDatabaseClient(config);
  await runMigrations(db);
  await seedDemoAccount(db);
  const { fetchFn, callCounts } = createMockFetch({ failAll: options.failExternalApis });
  const app = createApp({ db, config, fetchFn, disableRateLimit: true });
  return { app, db, callCounts };
}
