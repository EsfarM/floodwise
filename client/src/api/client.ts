import type {
  ChecklistItem,
  GeocodeResult,
  InsuranceInputs,
  PropertyComparisonItem,
  PublicUser,
  RiskAssessment,
  RiskLevel,
  SavedProperty,
} from '../types';

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
    ...init,
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }
  return data;
}

export const api = {
  auth: {
    me: () => apiRequest<{ user: PublicUser | null }>('/api/auth/me'),
    register: (payload: { email: string; password: string; fullName: string }) =>
      apiRequest<{ user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    login: (payload: { email: string; password: string }) =>
      apiRequest<{ user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    demo: () =>
      apiRequest<{ user: PublicUser }>('/api/auth/demo', {
        method: 'POST',
      }),
    logout: () =>
      apiRequest<{ ok: boolean }>('/api/auth/logout', {
        method: 'POST',
      }),
  },

  risk: {
    geocode: (q: string) =>
      apiRequest<{ results: GeocodeResult[] }>(`/api/risk/geocode?q=${encodeURIComponent(q)}`),
    lookup: (params: {
      lat: number;
      lng: number;
      address?: string;
      zip?: string | null;
      state?: string | null;
      county?: string | null;
    }) => {
      const qs = new URLSearchParams({
        lat: String(params.lat),
        lng: String(params.lng),
      });
      if (params.address) qs.set('address', params.address);
      if (params.zip) qs.set('zip', params.zip);
      if (params.state) qs.set('state', params.state);
      if (params.county) qs.set('county', params.county);
      return apiRequest<RiskAssessment>(`/api/risk/lookup?${qs.toString()}`);
    },
  },

  properties: {
    list: () => apiRequest<{ properties: SavedProperty[] }>('/api/properties'),
    create: (payload: {
      nickname: string;
      address: string;
      zipCode?: string | null;
      stateCode?: string | null;
      countyName?: string | null;
      latitude: number;
      longitude: number;
      floodZone: string;
      riskLevel: RiskLevel;
      sfha: boolean;
      bfeFt?: number | null;
      groundElevationFt?: number | null;
      freeboardFt?: number | null;
      notes?: string;
      insuranceInputs?: InsuranceInputs;
      checklistState?: ChecklistItem[];
    }) =>
      apiRequest<{ property: SavedProperty }>('/api/properties', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      id: number,
      payload: {
        nickname?: string;
        notes?: string;
        insuranceInputs?: InsuranceInputs;
        checklistState?: ChecklistItem[];
      }
    ) =>
      apiRequest<{ property: SavedProperty }>(`/api/properties/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    remove: (id: number) =>
      apiRequest<{ deletedId: number }>(`/api/properties/${id}`, {
        method: 'DELETE',
      }),
    compare: (ids: number[]) =>
      apiRequest<{ comparisons: PropertyComparisonItem[] }>('/api/properties/compare', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      }),
  },
};
