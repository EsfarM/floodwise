import type { DatabaseClient } from '../db/pool.js';
import type { ElevationInfo } from '../types.js';
import { getCachedPayload, setCachedPayload } from './cache.js';
import { fetchJsonWithTimeout, roundCoord, type FetchFn } from './http.js';

const USGS_EPQS_URL = 'https://epqs.nationalmap.gov/v1/json';
const USGS_CACHE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

interface UsgsEpqsResponse {
  value?: number | string;
}

export function buildElevationAnalysis(
  groundElevationFt: number | null,
  bfeFt: number | null,
  dataSource: 'live' | 'cached' | 'fallback',
  isFallback: boolean,
  sourceLabel: string
): ElevationInfo {
  if (groundElevationFt === null) {
    return {
      groundElevationFt: null,
      bfeFt,
      freeboardFt: null,
      freeboardStatus: 'unknown',
      plainEnglishExplanation:
        'Ground elevation data is currently unavailable for this point. Request an Elevation Certificate for site-specific accuracy.',
      dataSource,
      isFallback,
      sourceLabel,
    };
  }

  const roundedGround = Math.round(groundElevationFt * 10) / 10;

  if (bfeFt === null) {
    return {
      groundElevationFt: roundedGround,
      bfeFt: null,
      freeboardFt: null,
      freeboardStatus: 'unknown',
      plainEnglishExplanation: `Ground elevation is approximately ${roundedGround.toFixed(1)} ft. FEMA has not published a Base Flood Elevation (BFE) for this zone, which is common in low-risk Zone X areas.`,
      dataSource,
      isFallback,
      sourceLabel,
    };
  }

  const freeboardFt = Math.round((roundedGround - bfeFt) * 10) / 10;

  if (freeboardFt > 0.25) {
    return {
      groundElevationFt: roundedGround,
      bfeFt,
      freeboardFt,
      freeboardStatus: 'above',
      plainEnglishExplanation: `Ground sits ${freeboardFt.toFixed(1)} ft above the Base Flood Elevation (${bfeFt.toFixed(1)} ft). Positive freeboard lowers flood risk and often qualifies homes for reduced insurance premiums.`,
      dataSource,
      isFallback,
      sourceLabel,
    };
  }

  if (freeboardFt < -0.25) {
    return {
      groundElevationFt: roundedGround,
      bfeFt,
      freeboardFt,
      freeboardStatus: 'below',
      plainEnglishExplanation: `Ground sits ${Math.abs(freeboardFt).toFixed(1)} ft below the Base Flood Elevation (${bfeFt.toFixed(1)} ft). Elevating the first living floor, installing flood vents, and raising utilities are key mitigation steps.`,
      dataSource,
      isFallback,
      sourceLabel,
    };
  }

  return {
    groundElevationFt: roundedGround,
    bfeFt,
    freeboardFt,
    freeboardStatus: 'at',
    plainEnglishExplanation: `Ground is roughly level with the Base Flood Elevation (${bfeFt.toFixed(1)} ft). Your actual first-floor height above grade strongly affects flood risk and insurance pricing.`,
    dataSource,
    isFallback,
    sourceLabel,
  };
}

function estimateFallbackElevationFt(lat: number, lng: number): number {
  // Deterministic regional elevation fallback when USGS EPQS is unreachable.
  if (Math.abs(lat - 39.7392) < 0.5 && Math.abs(lng - -104.9619) < 0.5) {
    return 5286.4;
  }
  if (Math.abs(lat - 29.2794) < 0.2 && Math.abs(lng - -94.826) < 0.2) {
    return 6.5;
  }
  if (Math.abs(lat - 29.7589) < 0.3 && Math.abs(lng - -95.4613) < 0.3) {
    return 62.5;
  }
  if (Math.abs(lat - 29.9205) < 0.3 && Math.abs(lng - -90.1066) < 0.3) {
    return 5.4;
  }
  if (Math.abs(lat - 27.9378) < 0.3 && Math.abs(lng - -82.4848) < 0.3) {
    return 14.2;
  }
  if (lng < -103) {
    return 3200;
  }
  if (lat < 31 && lng > -98 && lng < -80) {
    return 18.5;
  }
  return 240.0;
}

export interface UsgsQueryOptions {
  timeoutMs: number;
  fetchFn?: FetchFn;
}

export async function lookupUsgsElevation(
  db: DatabaseClient,
  lat: number,
  lng: number,
  bfeFt: number | null,
  options: UsgsQueryOptions
): Promise<ElevationInfo> {
  const cacheKey = `usgs_epqs:${roundCoord(lat, 4)}:${roundCoord(lng, 4)}`;
  const cached = await getCachedPayload<{ groundElevationFt: number }>(db, cacheKey);
  if (cached && typeof cached.groundElevationFt === 'number') {
    return buildElevationAnalysis(
      cached.groundElevationFt,
      bfeFt,
      'cached',
      false,
      'USGS 3DEP Elevation Service (cached)'
    );
  }

  const url = `${USGS_EPQS_URL}?x=${encodeURIComponent(lng)}&y=${encodeURIComponent(lat)}&units=Feet`;

  try {
    const data = await fetchJsonWithTimeout<UsgsEpqsResponse>(url, {
      timeoutMs: options.timeoutMs,
      fetchFn: options.fetchFn,
    });

    const parsed =
      typeof data.value === 'number'
        ? data.value
        : typeof data.value === 'string'
          ? Number.parseFloat(data.value)
          : Number.NaN;

    if (!Number.isFinite(parsed) || parsed <= -100000) {
      const fallbackElev = estimateFallbackElevationFt(lat, lng);
      return buildElevationAnalysis(
        fallbackElev,
        bfeFt,
        'fallback',
        true,
        'Estimated / Fallback Data (USGS EPQS unavailable)'
      );
    }

    const rounded = Math.round(parsed * 10) / 10;
    await setCachedPayload(
      db,
      cacheKey,
      'usgs_epqs',
      { groundElevationFt: rounded },
      USGS_CACHE_TTL_SECONDS
    );

    return buildElevationAnalysis(
      rounded,
      bfeFt,
      'live',
      false,
      'USGS Elevation Point Query Service (Live)'
    );
  } catch {
    const fallbackElev = estimateFallbackElevationFt(lat, lng);
    return buildElevationAnalysis(
      fallbackElev,
      bfeFt,
      'fallback',
      true,
      'Estimated / Fallback Data (USGS EPQS unavailable)'
    );
  }
}
