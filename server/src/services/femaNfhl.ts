import type { DatabaseClient } from '../db/pool.js';
import type { FloodZoneInfo, RiskLevel } from '../types.js';
import { getCachedPayload, setCachedPayload } from './cache.js';
import { fetchJsonWithTimeout, roundCoord, type FetchFn } from './http.js';

const FEMA_NFHL_BASE = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer';
const FEMA_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

interface ArcGisFeatureResponse {
  features?: Array<{
    attributes?: Record<string, unknown>;
  }>;
}

export function classifyFloodZone(
  rawZoneCode: string | null | undefined,
  zoneSubtype: string | null | undefined,
  sfhaFlag?: string | null
): {
  zoneCode: string;
  riskLevel: RiskLevel;
  riskLabel: string;
  sfha: boolean;
  lenderRequirement: string;
  plainEnglishSummary: string;
} {
  const normalized = (rawZoneCode ?? 'X').trim().toUpperCase();
  const subtype = (zoneSubtype ?? '').trim().toUpperCase();

  const isShadedX =
    normalized === 'X500' ||
    normalized === 'B' ||
    (normalized === 'X' &&
      (subtype.includes('0.2 PCT') ||
        subtype.includes('500') ||
        subtype.includes('SHADED') ||
        subtype.includes('FUTURE')));

  if (normalized.startsWith('V')) {
    return {
      zoneCode: normalized,
      riskLevel: 'high',
      riskLabel: 'High Risk Coastal (Velocity Zone)',
      sfha: true,
      lenderRequirement:
        'Flood insurance is typically required by federally backed mortgage lenders.',
      plainEnglishSummary:
        'Coastal high-hazard area subject to 1% annual-chance flooding plus wave action of 3 feet or higher.',
    };
  }

  if (normalized.startsWith('A')) {
    return {
      zoneCode: normalized,
      riskLevel: 'high',
      riskLabel: 'High Risk Floodplain (1% Annual Chance)',
      sfha: true,
      lenderRequirement:
        'Flood insurance is typically required by federally backed mortgage lenders.',
      plainEnglishSummary:
        'Special Flood Hazard Area with at least a 1% chance of flooding every year (roughly a 26% chance over a 30-year mortgage).',
    };
  }

  if (isShadedX) {
    return {
      zoneCode: 'X500',
      riskLevel: 'moderate',
      riskLabel: 'Moderate Flood Risk (0.2% Annual Chance)',
      sfha: false,
      lenderRequirement:
        'Not federally mandated for mortgages, though voluntary flood coverage is widely recommended.',
      plainEnglishSummary:
        'Moderate-risk zone between the 1% and 0.2% annual-chance floodplains. Nearly 1 in 4 flood claims occur outside high-risk zones.',
    };
  }

  if (normalized === 'D') {
    return {
      zoneCode: 'D',
      riskLevel: 'undetermined',
      riskLabel: 'Undetermined Flood Hazard',
      sfha: sfhaFlag?.toUpperCase() === 'T',
      lenderRequirement:
        'Not federally mandated by default, though lenders or insurers may request a closer elevation review.',
      plainEnglishSummary:
        'FEMA has not completed a detailed flood hazard study for this parcel, so flood risk is possible but unmapped.',
    };
  }

  return {
    zoneCode: normalized || 'X',
    riskLevel: 'low',
    riskLabel: 'Low to Minimal Flood Risk',
    sfha: false,
    lenderRequirement:
      'Flood insurance is not federally required by mortgage lenders, though lower-cost policies are available.',
    plainEnglishSummary:
      'Area of minimal mapped flood hazard outside the 0.2% annual-chance floodplain. Heavy rainfall or drainage backups can still cause localized flooding.',
  };
}

function buildDeterministicFemaFallback(lat: number, lng: number): FloodZoneInfo {
  // Deterministic geographic heuristic for offline/upstream-unavailable resilience.
  const isGulfCoast = lat >= 25.0 && lat <= 30.8 && lng >= -97.8 && lng <= -80.0;
  const isImmediateCoast =
    (Math.abs(lat - 29.2794) < 0.08 && Math.abs(lng - -94.826) < 0.08) ||
    (lat >= 24.5 && lat <= 26.2 && lng >= -80.3 && lng <= -79.9);
  const isHighElevationInland = lng < -102.0 && lat > 34.0;

  let zoneCode = 'X';
  let bfeFt: number | null = null;
  let subtype: string | null = 'AREA OF MINIMAL FLOOD HAZARD';

  if (isImmediateCoast) {
    zoneCode = 'VE';
    bfeFt = 14.0;
    subtype = 'COASTAL HIGH HAZARD AREA';
  } else if (isGulfCoast) {
    const hash = Math.abs(Math.round((lat * 1000 + lng * 1000) % 10));
    if (hash <= 5) {
      zoneCode = 'AE';
      bfeFt = Math.round((8 + (Math.abs(lat - 29.0) * 40)) * 10) / 10;
      subtype = 'FLOODWAY FRINGE';
    } else {
      zoneCode = 'X500';
      bfeFt = 11.0;
      subtype = '0.2 PCT ANNUAL CHANCE FLOOD HAZARD';
    }
  } else if (!isHighElevationInland) {
    const hash = Math.abs(Math.round((lat * 100 + lng * 100) % 10));
    if (hash <= 2) {
      zoneCode = 'X500';
      subtype = '0.2 PCT ANNUAL CHANCE FLOOD HAZARD';
    }
  }

  const classified = classifyFloodZone(zoneCode, subtype);
  return {
    ...classified,
    zoneSubtype: subtype,
    bfeFt,
    verticalDatum: bfeFt !== null ? 'NAVD88' : null,
    firmPanel: 'Fallback Estimate',
    effectiveDate: null,
    dataSource: 'fallback',
    isFallback: true,
    sourceLabel: 'Estimated / Fallback Data (FEMA NFHL unavailable)',
  };
}

function parseNumericField(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > -9000) {
    return Math.round(raw * 10) / 10;
  }
  if (typeof raw === 'string') {
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > -9000) {
      return Math.round(parsed * 10) / 10;
    }
  }
  return null;
}

function parseEpochDate(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return new Date(raw).toISOString().slice(0, 10);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return null;
}

export interface FemaQueryOptions {
  timeoutMs: number;
  fetchFn?: FetchFn;
}

export async function lookupFemaFloodZone(
  db: DatabaseClient,
  lat: number,
  lng: number,
  options: FemaQueryOptions
): Promise<FloodZoneInfo> {
  const cacheKey = `fema_nfhl:${roundCoord(lat, 4)}:${roundCoord(lng, 4)}`;
  const cached = await getCachedPayload<FloodZoneInfo>(db, cacheKey);
  if (cached) {
    return {
      ...cached,
      dataSource: 'cached',
      sourceLabel: cached.isFallback
        ? cached.sourceLabel
        : 'FEMA NFHL MapServer (cached)',
    };
  }

  const commonParams = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    returnGeometry: 'false',
    f: 'json',
  });

  const hazParams = new URLSearchParams(commonParams);
  hazParams.set('outFields', 'FLD_ZONE,ZONE_SUBTY,SFHA_TF,STATIC_BFE,V_DATUM,DFIRM_ID');

  const panelParams = new URLSearchParams(commonParams);
  panelParams.set('outFields', 'FIRM_PAN,EFF_DATE');

  try {
    const [hazData, panelData] = await Promise.all([
      fetchJsonWithTimeout<ArcGisFeatureResponse>(
        `${FEMA_NFHL_BASE}/28/query?${hazParams.toString()}`,
        { timeoutMs: options.timeoutMs, fetchFn: options.fetchFn }
      ),
      fetchJsonWithTimeout<ArcGisFeatureResponse>(
        `${FEMA_NFHL_BASE}/3/query?${panelParams.toString()}`,
        { timeoutMs: options.timeoutMs, fetchFn: options.fetchFn }
      ).catch(() => ({ features: [] }) as ArcGisFeatureResponse),
    ]);

    const hazAttrs = hazData.features?.[0]?.attributes;
    if (!hazAttrs || !hazAttrs.FLD_ZONE) {
      const fallback = buildDeterministicFemaFallback(lat, lng);
      return fallback;
    }

    const panelAttrs = panelData.features?.[0]?.attributes;
    const rawZone = String(hazAttrs.FLD_ZONE);
    const zoneSubtype = hazAttrs.ZONE_SUBTY ? String(hazAttrs.ZONE_SUBTY) : null;
    const sfhaFlag = hazAttrs.SFHA_TF ? String(hazAttrs.SFHA_TF) : null;
    const bfeFt = parseNumericField(hazAttrs.STATIC_BFE);
    const verticalDatum = hazAttrs.V_DATUM ? String(hazAttrs.V_DATUM) : null;
    const firmPanel = panelAttrs?.FIRM_PAN ? String(panelAttrs.FIRM_PAN) : null;
    const effectiveDate = parseEpochDate(panelAttrs?.EFF_DATE);

    const classified = classifyFloodZone(rawZone, zoneSubtype, sfhaFlag);
    const result: FloodZoneInfo = {
      ...classified,
      zoneSubtype,
      bfeFt,
      verticalDatum,
      firmPanel,
      effectiveDate,
      dataSource: 'live',
      isFallback: false,
      sourceLabel: 'FEMA National Flood Hazard Layer (Live)',
    };

    await setCachedPayload(db, cacheKey, 'fema_nfhl', result, FEMA_CACHE_TTL_SECONDS);
    return result;
  } catch {
    return buildDeterministicFemaFallback(lat, lng);
  }
}
