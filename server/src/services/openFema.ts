import type { DatabaseClient } from '../db/pool.js';
import type {
  DisasterDeclarationItem,
  NfipClaimsSummary,
  NfipPolicyBenchmark,
  OpenFemaSummary,
} from '../types.js';
import { getCachedPayload, setCachedPayload } from './cache.js';
import { fetchJsonWithTimeout, type FetchFn } from './http.js';

const OPENFEMA_V3_BASE = 'https://www.fema.gov/api/open/v3';
const OPENFEMA_V2_BASE = 'https://www.fema.gov/api/open/v2';
const OPENFEMA_CACHE_TTL_SECONDS = 24 * 60 * 60; // 24 hours to stay well below 200 req/5-min

interface OpenFemaPolicyRow {
  policyCost?: number | null;
  totalBuildingInsuranceCoverage?: number | null;
  totalContentsInsuranceCoverage?: number | null;
}

interface OpenFemaPoliciesResponse {
  NfipPolicies?: OpenFemaPolicyRow[];
  FimaNfipPolicies?: OpenFemaPolicyRow[];
}

interface OpenFemaClaimRow {
  yearOfLoss?: number | null;
  amountPaidOnBuildingClaim?: number | null;
  amountPaidOnContentsClaim?: number | null;
}

interface OpenFemaClaimsResponse {
  NfipClaims?: OpenFemaClaimRow[];
  FimaNfipClaims?: OpenFemaClaimRow[];
}

interface OpenFemaDisasterRow {
  disasterNumber?: number;
  declarationTitle?: string;
  incidentType?: string;
  declarationDate?: string;
  designatedArea?: string;
  state?: string;
}

interface OpenFemaDisastersResponse {
  DisasterDeclarationsSummaries?: OpenFemaDisasterRow[];
}

function sanitizeODataString(value: string): string {
  return value.replace(/[^A-Za-z0-9\s-]/g, '').trim();
}

function buildDeterministicOpenFemaFallback(
  zipCode: string | null,
  stateCode: string | null,
  zoneCode: string
): OpenFemaSummary {
  const zoneUpper = zoneCode.toUpperCase();
  const isCoastal = zoneUpper.startsWith('V');
  const isHighRisk = zoneUpper.startsWith('A');
  const isModerate = zoneUpper === 'X500' || zoneUpper === 'B';

  const avgPremium = isCoastal ? 3450 : isHighRisk ? 1980 : isModerate ? 890 : 620;
  const claimCount = isCoastal ? 84 : isHighRisk ? 62 : isModerate ? 19 : 6;
  const avgBuilding = isCoastal ? 78500 : isHighRisk ? 48200 : isModerate ? 24500 : 14800;
  const avgContents = isCoastal ? 18400 : isHighRisk ? 11600 : isModerate ? 6100 : 3900;
  const scopeLabel = zipCode
    ? `ZIP ${zipCode} (Fallback Estimate)`
    : stateCode
      ? `${stateCode} Benchmark (Fallback Estimate)`
      : 'National Zone Benchmark (Fallback Estimate)';

  const state = stateCode ?? 'US';
  const disasters: DisasterDeclarationItem[] = [
    {
      disasterNumber: 4781,
      title: 'Severe Storms, Straight-line Winds, and Flooding',
      incidentType: 'Flood',
      declarationDate: '2024-05-17',
      designatedArea: state === 'TX' ? 'Harris / Galveston Area' : `${state} Regional Area`,
      state,
    },
    {
      disasterNumber: 4673,
      title: 'Coastal Hurricane and Tropical Storm Surge',
      incidentType: 'Hurricane',
      declarationDate: '2022-09-29',
      designatedArea: `${state} Coastal & Inland Counties`,
      state,
    },
    {
      disasterNumber: 4586,
      title: 'Severe Weather and Flash Flooding Event',
      incidentType: 'Severe Storm',
      declarationDate: '2021-06-08',
      designatedArea: `${state} Regional Area`,
      state,
    },
  ];

  return {
    policies: {
      samplePolicyCount: 40,
      averageAnnualPremium: avgPremium,
      averageBuildingCoverage: 235000,
      averageContentsCoverage: 65000,
      scopeLabel,
    },
    claims: {
      historicalClaimCount: claimCount,
      averageTotalPayout: avgBuilding + avgContents,
      averageBuildingPayout: avgBuilding,
      averageContentsPayout: avgContents,
      mostRecentClaimYear: 2024,
      scopeLabel,
    },
    disasters,
    dataSource: 'fallback',
    isFallback: true,
    sourceLabel: 'Estimated / Fallback Data (OpenFEMA unavailable)',
  };
}

export interface OpenFemaQueryOptions {
  timeoutMs: number;
  fetchFn?: FetchFn;
}

export async function lookupOpenFemaData(
  db: DatabaseClient,
  params: {
    zipCode: string | null;
    stateCode: string | null;
    countyName: string | null;
    zoneCode: string;
  },
  options: OpenFemaQueryOptions
): Promise<OpenFemaSummary> {
  const cleanZip = params.zipCode ? sanitizeODataString(params.zipCode).slice(0, 5) : null;
  const cleanState = params.stateCode
    ? sanitizeODataString(params.stateCode).toUpperCase().slice(0, 2)
    : null;
  const cleanZone = sanitizeODataString(params.zoneCode).toUpperCase() || 'X';

  const cacheKey = `openfema_v3:${cleanZip ?? 'nozip'}:${cleanState ?? 'nostate'}:${cleanZone}`;
  const cached = await getCachedPayload<OpenFemaSummary>(db, cacheKey);
  if (cached) {
    return {
      ...cached,
      dataSource: 'cached',
      sourceLabel: cached.isFallback ? cached.sourceLabel : 'OpenFEMA NFIP & Disasters (cached)',
    };
  }

  const fallback = buildDeterministicOpenFemaFallback(cleanZip, cleanState, cleanZone);
  if (!cleanZip && !cleanState) {
    return fallback;
  }

  const policyFilter = cleanZip
    ? `reportedZipCode eq '${cleanZip}'`
    : `propertyState eq '${cleanState}' and ratedFloodZone eq '${cleanZone === 'X500' ? 'X' : cleanZone}'`;

  const claimFilter = cleanZip
    ? `reportedZipCode eq '${cleanZip}'`
    : `state eq '${cleanState}'`;

  const disasterFilterParts = [
    "(incidentType eq 'Flood' or incidentType eq 'Hurricane' or incidentType eq 'Severe Storm' or incidentType eq 'Coastal Storm')",
  ];
  if (cleanState) {
    disasterFilterParts.unshift(`state eq '${cleanState}'`);
  }
  const disasterFilter = disasterFilterParts.join(' and ');

  const policiesUrl = `${OPENFEMA_V3_BASE}/NfipPolicies?$filter=${encodeURIComponent(policyFilter)}&$top=100&$select=policyCost,totalBuildingInsuranceCoverage,totalContentsInsuranceCoverage`;
  const claimsUrl = `${OPENFEMA_V3_BASE}/NfipClaims?$filter=${encodeURIComponent(claimFilter)}&$orderby=${encodeURIComponent('yearOfLoss desc')}&$top=100&$select=yearOfLoss,amountPaidOnBuildingClaim,amountPaidOnContentsClaim`;
  const disastersUrl = `${OPENFEMA_V2_BASE}/DisasterDeclarationsSummaries?$filter=${encodeURIComponent(disasterFilter)}&$orderby=${encodeURIComponent('declarationDate desc')}&$top=15&$select=disasterNumber,declarationTitle,incidentType,declarationDate,designatedArea,state`;

  const [policiesSettled, claimsSettled, disastersSettled] = await Promise.allSettled([
    fetchJsonWithTimeout<OpenFemaPoliciesResponse>(policiesUrl, {
      timeoutMs: options.timeoutMs,
      fetchFn: options.fetchFn,
    }),
    fetchJsonWithTimeout<OpenFemaClaimsResponse>(claimsUrl, {
      timeoutMs: options.timeoutMs,
      fetchFn: options.fetchFn,
    }),
    fetchJsonWithTimeout<OpenFemaDisastersResponse>(disastersUrl, {
      timeoutMs: options.timeoutMs,
      fetchFn: options.fetchFn,
    }),
  ]);

  const anySucceeded =
    policiesSettled.status === 'fulfilled' ||
    claimsSettled.status === 'fulfilled' ||
    disastersSettled.status === 'fulfilled';

  if (!anySucceeded) {
    return fallback;
  }

  const scopeLabel = cleanZip ? `ZIP ${cleanZip}` : `${cleanState} (${cleanZone})`;
  let anyFallbackSubfeed = false;

  let policies: NfipPolicyBenchmark = fallback.policies;
  if (policiesSettled.status === 'fulfilled') {
    const policyRows =
      policiesSettled.value.NfipPolicies ?? policiesSettled.value.FimaNfipPolicies ?? [];
    const validCosts = policyRows
      .map((row) => row.policyCost)
      .filter((val): val is number => typeof val === 'number' && val > 50 && val < 50000);
    const validBldgCov = policyRows
      .map((row) => row.totalBuildingInsuranceCoverage)
      .filter((val): val is number => typeof val === 'number' && val > 0);
    const validContCov = policyRows
      .map((row) => row.totalContentsInsuranceCoverage)
      .filter((val): val is number => typeof val === 'number' && val >= 0);

    policies = {
      samplePolicyCount: policyRows.length,
      averageAnnualPremium:
        validCosts.length > 0
          ? Math.round(validCosts.reduce((sum, val) => sum + val, 0) / validCosts.length)
          : null,
      averageBuildingCoverage:
        validBldgCov.length > 0
          ? Math.round(validBldgCov.reduce((sum, val) => sum + val, 0) / validBldgCov.length)
          : null,
      averageContentsCoverage:
        validContCov.length > 0
          ? Math.round(validContCov.reduce((sum, val) => sum + val, 0) / validContCov.length)
          : null,
      scopeLabel,
    };
  } else {
    anyFallbackSubfeed = true;
  }

  let claims: NfipClaimsSummary = fallback.claims;
  if (claimsSettled.status === 'fulfilled') {
    const claimRows =
      claimsSettled.value.NfipClaims ?? claimsSettled.value.FimaNfipClaims ?? [];
    let totalBuildingPaid = 0;
    let totalContentsPaid = 0;
    let mostRecentClaimYear: number | null = null;

    for (const row of claimRows) {
      totalBuildingPaid +=
        typeof row.amountPaidOnBuildingClaim === 'number' ? row.amountPaidOnBuildingClaim : 0;
      totalContentsPaid +=
        typeof row.amountPaidOnContentsClaim === 'number' ? row.amountPaidOnContentsClaim : 0;
      if (typeof row.yearOfLoss === 'number') {
        if (mostRecentClaimYear === null || row.yearOfLoss > mostRecentClaimYear) {
          mostRecentClaimYear = row.yearOfLoss;
        }
      }
    }

    const claimDivisor = Math.max(1, claimRows.length);
    claims = {
      historicalClaimCount: claimRows.length,
      averageBuildingPayout: claimRows.length > 0 ? Math.round(totalBuildingPaid / claimDivisor) : 0,
      averageContentsPayout: claimRows.length > 0 ? Math.round(totalContentsPaid / claimDivisor) : 0,
      averageTotalPayout:
        claimRows.length > 0
          ? Math.round((totalBuildingPaid + totalContentsPaid) / claimDivisor)
          : 0,
      mostRecentClaimYear,
      scopeLabel,
    };
  } else {
    anyFallbackSubfeed = true;
  }

  let disasters: DisasterDeclarationItem[] = fallback.disasters;
  if (disastersSettled.status === 'fulfilled') {
    const seenDisasterNumbers = new Set<number>();
    disasters = [];
    for (const row of disastersSettled.value.DisasterDeclarationsSummaries ?? []) {
      if (typeof row.disasterNumber !== 'number' || seenDisasterNumbers.has(row.disasterNumber)) {
        continue;
      }
      seenDisasterNumbers.add(row.disasterNumber);
      disasters.push({
        disasterNumber: row.disasterNumber,
        title: row.declarationTitle ?? 'Federal Disaster Declaration',
        incidentType: row.incidentType ?? 'Flood',
        declarationDate: row.declarationDate ? row.declarationDate.slice(0, 10) : '',
        designatedArea: row.designatedArea ?? params.countyName ?? cleanState ?? 'Regional Area',
        state: row.state ?? cleanState ?? '',
      });
      if (disasters.length >= 6) {
        break;
      }
    }
  } else {
    anyFallbackSubfeed = true;
  }

  const result: OpenFemaSummary = {
    policies,
    claims,
    disasters,
    dataSource: anyFallbackSubfeed ? 'fallback' : 'live',
    isFallback: anyFallbackSubfeed,
    sourceLabel: anyFallbackSubfeed
      ? 'Estimated / Fallback Data (Partial OpenFEMA response)'
      : 'OpenFEMA NFIP & Disaster Declarations (Live)',
  };

  if (!anyFallbackSubfeed) {
    await setCachedPayload(db, cacheKey, 'openfema', result, OPENFEMA_CACHE_TTL_SECONDS);
  }
  return result;
}
