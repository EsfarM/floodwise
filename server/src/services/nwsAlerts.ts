import type { DatabaseClient } from '../db/pool.js';
import type { WeatherAlertItem, WeatherAlertsResult } from '../types.js';
import { getCachedPayload, setCachedPayload } from './cache.js';
import { fetchJsonWithTimeout, roundCoord, type FetchFn } from './http.js';

const NWS_ALERTS_BASE = 'https://api.weather.gov/alerts/active';
const NWS_CACHE_TTL_SECONDS = 15 * 60; // 15 minutes

interface NwsGeoJsonResponse {
  features?: Array<{
    id?: string;
    properties?: {
      id?: string;
      event?: string;
      severity?: string;
      urgency?: string;
      headline?: string;
      description?: string;
      instruction?: string | null;
      effective?: string | null;
      expires?: string | null;
    };
  }>;
}

const FLOOD_KEYWORDS = [
  'flood',
  'surge',
  'coastal',
  'hurricane',
  'tropical',
  'tsunami',
  'hydrologic',
  'rain',
];

function isFloodRelatedEvent(event: string): boolean {
  const lower = event.toLowerCase();
  return FLOOD_KEYWORDS.some((keyword) => lower.includes(keyword));
}

export interface NwsQueryOptions {
  timeoutMs: number;
  userAgent: string;
  fetchFn?: FetchFn;
}

export async function lookupNwsAlerts(
  db: DatabaseClient,
  lat: number,
  lng: number,
  options: NwsQueryOptions
): Promise<WeatherAlertsResult> {
  const cacheKey = `nws_alerts:${roundCoord(lat, 3)}:${roundCoord(lng, 3)}`;
  const cached = await getCachedPayload<WeatherAlertsResult>(db, cacheKey);
  if (cached) {
    return {
      ...cached,
      dataSource: 'cached',
      sourceLabel: cached.isFallback ? cached.sourceLabel : 'National Weather Service (cached)',
    };
  }

  const url = `${NWS_ALERTS_BASE}?point=${lat.toFixed(4)},${lng.toFixed(4)}`;

  try {
    const data = await fetchJsonWithTimeout<NwsGeoJsonResponse>(url, {
      timeoutMs: options.timeoutMs,
      headers: {
        'User-Agent': options.userAgent,
        Accept: 'application/geo+json',
      },
      fetchFn: options.fetchFn,
    });

    const alerts: WeatherAlertItem[] = (data.features ?? [])
      .map((feature, index) => {
        const props = feature.properties ?? {};
        const event = props.event ?? 'Weather Advisory';
        return {
          id: props.id ?? feature.id ?? `nws-${index}`,
          event,
          severity: props.severity ?? 'Unknown',
          urgency: props.urgency ?? 'Unknown',
          headline: props.headline ?? event,
          description: props.description ?? '',
          instruction: props.instruction ?? null,
          effective: props.effective ?? null,
          expires: props.expires ?? null,
          isFloodRelated: isFloodRelatedEvent(event),
        };
      })
      .sort((a, b) => Number(b.isFloodRelated) - Number(a.isFloodRelated))
      .slice(0, 5);

    const result: WeatherAlertsResult = {
      alerts,
      hasFloodAlert: alerts.some((item) => item.isFloodRelated),
      dataSource: 'live',
      isFallback: false,
      sourceLabel: 'National Weather Service Active Alerts (Live)',
    };

    await setCachedPayload(db, cacheKey, 'nws_alerts', result, NWS_CACHE_TTL_SECONDS);
    return result;
  } catch {
    return {
      alerts: [],
      hasFloodAlert: false,
      dataSource: 'fallback',
      isFallback: true,
      sourceLabel: 'Estimated / Fallback Data (NWS alert feed unavailable)',
    };
  }
}
