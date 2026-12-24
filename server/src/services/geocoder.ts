import type { DatabaseClient } from '../db/pool.js';
import type { GeocodeResult } from '../types.js';
import { getCachedPayload, setCachedPayload } from './cache.js';
import { fetchJsonWithTimeout, roundCoord, type FetchFn } from './http.js';

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const GEOCODE_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;

const US_STATE_ABBREV: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC',
  florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL',
  indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK',
  oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

const FALLBACK_CITIES: GeocodeResult[] = [
  {
    displayName: 'Galveston, Galveston County, Texas 77550',
    latitude: 29.2794,
    longitude: -94.826,
    zipCode: '77550',
    stateCode: 'TX',
    countyName: 'Galveston County',
    isFallback: true,
  },
  {
    displayName: 'Houston, Harris County, Texas 77056',
    latitude: 29.7589,
    longitude: -95.4613,
    zipCode: '77056',
    stateCode: 'TX',
    countyName: 'Harris County',
    isFallback: true,
  },
  {
    displayName: 'New Orleans, Orleans Parish, Louisiana 70115',
    latitude: 29.9205,
    longitude: -90.1066,
    zipCode: '70115',
    stateCode: 'LA',
    countyName: 'Orleans Parish',
    isFallback: true,
  },
  {
    displayName: 'Tampa, Hillsborough County, Florida 33609',
    latitude: 27.9378,
    longitude: -82.4848,
    zipCode: '33609',
    stateCode: 'FL',
    countyName: 'Hillsborough County',
    isFallback: true,
  },
  {
    displayName: 'Miami Beach, Miami-Dade County, Florida 33139',
    latitude: 25.7907,
    longitude: -80.13,
    zipCode: '33139',
    stateCode: 'FL',
    countyName: 'Miami-Dade County',
    isFallback: true,
  },
  {
    displayName: 'Charleston, Charleston County, South Carolina 29401',
    latitude: 32.7765,
    longitude: -79.9311,
    zipCode: '29401',
    stateCode: 'SC',
    countyName: 'Charleston County',
    isFallback: true,
  },
  {
    displayName: 'Denver, Denver County, Colorado 80206',
    latitude: 39.7392,
    longitude: -104.9619,
    zipCode: '80206',
    stateCode: 'CO',
    countyName: 'Denver County',
    isFallback: true,
  },
];

interface NominatimAddress {
  postcode?: string;
  state?: string;
  county?: string;
  'ISO3166-2-lvl4'?: string;
}

interface NominatimItem {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: NominatimAddress;
}

function parseStateCode(address?: NominatimAddress): string | null {
  if (!address) return null;
  const iso = address['ISO3166-2-lvl4'];
  if (iso && iso.startsWith('US-') && iso.length === 5) {
    return iso.slice(3).toUpperCase();
  }
  if (address.state) {
    const mapped = US_STATE_ABBREV[address.state.toLowerCase()];
    if (mapped) return mapped;
    if (address.state.length === 2) return address.state.toUpperCase();
  }
  return null;
}

function parseZipCode(postcode?: string): string | null {
  if (!postcode) return null;
  const match = postcode.match(/\d{5}/);
  return match ? match[0] : null;
}

export interface GeocodeOptions {
  timeoutMs: number;
  userAgent: string;
  fetchFn?: FetchFn;
}

export async function searchAddresses(
  db: DatabaseClient,
  query: string,
  options: GeocodeOptions
): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  // Allow direct "lat, lng" coordinate input as a built-in fallback.
  const coordMatch = trimmed.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (coordMatch) {
    const lat = Number.parseFloat(coordMatch[1]);
    const lng = Number.parseFloat(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return [
        {
          displayName: `Coordinates (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          latitude: lat,
          longitude: lng,
          zipCode: null,
          stateCode: null,
          countyName: null,
          isFallback: false,
        },
      ];
    }
  }

  const cacheKey = `geocode_search:${trimmed.toLowerCase()}`;
  const cached = await getCachedPayload<GeocodeResult[]>(db, cacheKey);
  if (cached) {
    return cached;
  }

  const url = `${NOMINATIM_BASE}/search?q=${encodeURIComponent(trimmed)}&format=jsonv2&addressdetails=1&countrycodes=us&limit=5`;

  try {
    const data = await fetchJsonWithTimeout<NominatimItem[]>(url, {
      timeoutMs: options.timeoutMs,
      headers: {
        'User-Agent': options.userAgent,
      },
      fetchFn: options.fetchFn,
    });

    const results: GeocodeResult[] = data
      .filter((item) => item.lat && item.lon)
      .map((item) => ({
        displayName: item.display_name ?? trimmed,
        latitude: Number.parseFloat(item.lat as string),
        longitude: Number.parseFloat(item.lon as string),
        zipCode: parseZipCode(item.address?.postcode),
        stateCode: parseStateCode(item.address),
        countyName: item.address?.county ?? null,
        isFallback: false,
      }));

    await setCachedPayload(db, cacheKey, 'nominatim_search', results, GEOCODE_CACHE_TTL_SECONDS);
    return results;
  } catch {
    const lower = trimmed.toLowerCase();
    const matched = FALLBACK_CITIES.filter((city) =>
      city.displayName.toLowerCase().includes(lower)
    );
    return matched.length > 0 ? matched : FALLBACK_CITIES.slice(0, 3);
  }
}

export async function reverseGeocode(
  db: DatabaseClient,
  lat: number,
  lng: number,
  options: GeocodeOptions
): Promise<GeocodeResult> {
  const cacheKey = `geocode_reverse:${roundCoord(lat, 4)}:${roundCoord(lng, 4)}`;
  const cached = await getCachedPayload<GeocodeResult>(db, cacheKey);
  if (cached) {
    return cached;
  }

  const url = `${NOMINATIM_BASE}/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&format=jsonv2&addressdetails=1`;

  try {
    const item = await fetchJsonWithTimeout<NominatimItem>(url, {
      timeoutMs: options.timeoutMs,
      headers: {
        'User-Agent': options.userAgent,
      },
      fetchFn: options.fetchFn,
    });

    const result: GeocodeResult = {
      displayName: item.display_name ?? `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      latitude: lat,
      longitude: lng,
      zipCode: parseZipCode(item.address?.postcode),
      stateCode: parseStateCode(item.address),
      countyName: item.address?.county ?? null,
      isFallback: false,
    };

    await setCachedPayload(db, cacheKey, 'nominatim_reverse', result, GEOCODE_CACHE_TTL_SECONDS);
    return result;
  } catch {
    return {
      displayName: `Selected Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      latitude: lat,
      longitude: lng,
      zipCode: null,
      stateCode: null,
      countyName: null,
      isFallback: true,
    };
  }
}
