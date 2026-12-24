export type RiskLevel = 'high' | 'moderate' | 'low' | 'undetermined';
export type FoundationType = 'slab' | 'crawlspace' | 'elevated';
export type DataSourceStatus = 'live' | 'cached' | 'fallback';
export type BasemapId = 'street' | 'light' | 'satellite';

export interface PublicUser {
  id: number;
  email: string;
  fullName: string;
  isDemo: boolean;
  createdAt: string;
}

export interface FloodZoneInfo {
  zoneCode: string;
  zoneSubtype: string | null;
  riskLevel: RiskLevel;
  riskLabel: string;
  sfha: boolean;
  lenderRequirement: string;
  plainEnglishSummary: string;
  bfeFt: number | null;
  verticalDatum: string | null;
  firmPanel: string | null;
  effectiveDate: string | null;
  dataSource: DataSourceStatus;
  isFallback: boolean;
  sourceLabel: string;
}

export interface ElevationInfo {
  groundElevationFt: number | null;
  bfeFt: number | null;
  freeboardFt: number | null;
  freeboardStatus: 'above' | 'at' | 'below' | 'unknown';
  plainEnglishExplanation: string;
  dataSource: DataSourceStatus;
  isFallback: boolean;
  sourceLabel: string;
}

export interface NfipPolicyBenchmark {
  samplePolicyCount: number;
  averageAnnualPremium: number | null;
  averageBuildingCoverage: number | null;
  averageContentsCoverage: number | null;
  scopeLabel: string;
}

export interface NfipClaimsSummary {
  historicalClaimCount: number;
  averageTotalPayout: number;
  averageBuildingPayout: number;
  averageContentsPayout: number;
  mostRecentClaimYear: number | null;
  scopeLabel: string;
}

export interface DisasterDeclarationItem {
  disasterNumber: number;
  title: string;
  incidentType: string;
  declarationDate: string;
  designatedArea: string;
  state: string;
}

export interface OpenFemaSummary {
  policies: NfipPolicyBenchmark;
  claims: NfipClaimsSummary;
  disasters: DisasterDeclarationItem[];
  dataSource: DataSourceStatus;
  isFallback: boolean;
  sourceLabel: string;
}

export interface WeatherAlertItem {
  id: string;
  event: string;
  severity: string;
  urgency: string;
  headline: string;
  description: string;
  instruction: string | null;
  effective: string | null;
  expires: string | null;
  isFloodRelated: boolean;
}

export interface WeatherAlertsResult {
  alerts: WeatherAlertItem[];
  hasFloodAlert: boolean;
  dataSource: DataSourceStatus;
  isFallback: boolean;
  sourceLabel: string;
}

export interface MitigationOptions {
  engineeredFloodVents: boolean;
  elevateUtilities: boolean;
  increaseDeductibleTo5000: boolean;
  backflowValves: boolean;
}

export interface InsuranceInputs {
  buildingCoverage: number;
  contentsCoverage: number;
  deductible: number;
  firstFloorOffsetFt: number;
  foundationType: FoundationType;
  mitigations: MitigationOptions;
}

export interface MitigationImpact {
  id: keyof MitigationOptions;
  label: string;
  description: string;
  estimatedUpfrontCost: number;
  annualSavings: number;
  paybackYears: number | null;
  enabled: boolean;
}

export interface InsuranceEstimate {
  annualEstimateLow: number;
  annualEstimateMid: number;
  annualEstimateHigh: number;
  monthlyEstimateMid: number;
  baselineAnnualPremium: number;
  baselineSource: 'openfema_local' | 'zone_benchmark';
  baselineSourceLabel: string;
  effectiveFreeboardFt: number | null;
  totalMitigationSavings: number;
  mitigationBreakdown: MitigationImpact[];
  factorSummary: {
    coverageFactor: number;
    deductibleFactor: number;
    elevationFactor: number;
    foundationFactor: number;
    mitigationFactor: number;
  };
  disclaimer: string;
}

export interface ChecklistItem {
  id: string;
  title: string;
  category: 'before' | 'insurance' | 'mitigation' | 'emergency';
  completed: boolean;
}

export interface SavedProperty {
  id: number;
  userId: number;
  nickname: string;
  address: string;
  zipCode: string | null;
  stateCode: string | null;
  countyName: string | null;
  latitude: number;
  longitude: number;
  floodZone: string;
  riskLevel: RiskLevel;
  sfha: boolean;
  bfeFt: number | null;
  groundElevationFt: number | null;
  freeboardFt: number | null;
  notes: string;
  insuranceInputs: InsuranceInputs;
  checklistState: ChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface RiskAssessment {
  location: {
    latitude: number;
    longitude: number;
    address: string;
    zipCode: string | null;
    stateCode: string | null;
    countyName: string | null;
  };
  floodZone: FloodZoneInfo;
  elevation: ElevationInfo;
  openFema: OpenFemaSummary;
  weatherAlerts: WeatherAlertsResult;
  defaultInsuranceEstimate: InsuranceEstimate;
  anyFallbackUsed: boolean;
  generatedAt: string;
}

export interface GeocodeResult {
  displayName: string;
  latitude: number;
  longitude: number;
  zipCode: string | null;
  stateCode: string | null;
  countyName: string | null;
  isFallback: boolean;
}

export interface PropertyComparisonItem {
  property: SavedProperty;
  insuranceEstimate: InsuranceEstimate;
  localClaims: NfipClaimsSummary;
  dataSource: DataSourceStatus;
  isFallback: boolean;
  checklistProgress: {
    completed: number;
    total: number;
  };
}

export interface LayerVisibility {
  floodHazardZones: boolean;
  baseFloodElevations: boolean;
  firmPanels: boolean;
  savedHomes: boolean;
}
