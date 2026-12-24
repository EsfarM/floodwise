import type {
  ChecklistItem,
  FoundationType,
  InsuranceEstimate,
  InsuranceInputs,
  MitigationImpact,
  NfipPolicyBenchmark,
} from '../types';

export const INSURANCE_DISCLAIMER =
  'Educational estimate only, not a binding NFIP or private insurance quote. Actual Risk Rating 2.0 premiums depend on verified first-floor height, distance to water, replacement cost value, and underwriting review.';

export function defaultInsuranceInputs(): InsuranceInputs {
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
  };
}

export function defaultChecklist(): ChecklistItem[] {
  return [
    {
      id: 'elevation-cert',
      title: 'Obtain or locate an official Elevation Certificate for your home',
      category: 'insurance',
      completed: false,
    },
    {
      id: 'compare-nfip-private',
      title: 'Compare NFIP quotes with private flood insurance options',
      category: 'insurance',
      completed: false,
    },
    {
      id: 'home-inventory',
      title: 'Photograph rooms, appliances, and valuables for claims documentation',
      category: 'before',
      completed: false,
    },
    {
      id: 'flood-vents',
      title: 'Inspect crawlspace or foundation flood vents for debris and clearance',
      category: 'mitigation',
      completed: false,
    },
    {
      id: 'elevate-utilities',
      title: 'Confirm HVAC condenser, water heater, and electrical panel height relative to BFE',
      category: 'mitigation',
      completed: false,
    },
    {
      id: 'sump-battery',
      title: 'Test sump pump and verify battery backup before peak storm season',
      category: 'mitigation',
      completed: false,
    },
    {
      id: 'evacuation-kit',
      title: 'Pack waterproof go-bag with copies of policies, IDs, and 72-hour supplies',
      category: 'emergency',
      completed: false,
    },
    {
      id: 'nws-alerts',
      title: 'Enable Wireless Emergency Alerts and local flood watch notifications',
      category: 'emergency',
      completed: false,
    },
  ];
}

const ZONE_BASELINES: Record<string, number> = {
  VE: 3600,
  V: 3400,
  AE: 1950,
  A: 1850,
  AO: 1550,
  AH: 1550,
  AR: 1450,
  A99: 1150,
  X500: 850,
  B: 850,
  D: 1150,
  X: 580,
  C: 580,
};

function getZoneBaseline(zoneCode: string): number {
  const upper = zoneCode.trim().toUpperCase();
  if (ZONE_BASELINES[upper] !== undefined) return ZONE_BASELINES[upper];
  if (upper.startsWith('V')) return ZONE_BASELINES.VE;
  if (upper.startsWith('A')) return ZONE_BASELINES.AE;
  return ZONE_BASELINES.X;
}

function getDeductibleFactor(deductible: number): number {
  const clamped = Math.max(1250, Math.min(10000, deductible));
  if (clamped <= 2000) {
    const t = (clamped - 1250) / (2000 - 1250);
    return Number((1.07 - t * 0.07).toFixed(3));
  }
  if (clamped <= 5000) {
    const t = (clamped - 2000) / (5000 - 2000);
    return Number((1.0 - t * 0.14).toFixed(3));
  }
  const t = (clamped - 5000) / (10000 - 5000);
  return Number((0.86 - t * 0.12).toFixed(3));
}

function getFoundationFactor(foundationType: FoundationType): number {
  if (foundationType === 'elevated') return 0.82;
  if (foundationType === 'crawlspace') return 0.98;
  return 1.05;
}

function getElevationFactor(
  effectiveFreeboardFt: number | null,
  firstFloorOffsetFt: number
): number {
  if (effectiveFreeboardFt !== null) {
    if (effectiveFreeboardFt >= 0) {
      const capped = Math.min(4.5, effectiveFreeboardFt);
      return Number(Math.max(0.6, 1 - capped * 0.09).toFixed(3));
    }
    const depthBelow = Math.min(6.5, Math.abs(effectiveFreeboardFt));
    return Number(Math.min(1.85, 1 + depthBelow * 0.13).toFixed(3));
  }
  const clampedOffset = Math.max(-2, Math.min(6, firstFloorOffsetFt));
  return Number((1.04 - (clampedOffset + 2) * 0.022).toFixed(3));
}

export function calculateInsuranceEstimate(params: {
  zoneCode: string;
  groundElevationFt: number | null;
  bfeFt: number | null;
  inputs: InsuranceInputs;
  localPolicyBenchmark?: NfipPolicyBenchmark | null;
}): InsuranceEstimate {
  const { zoneCode, groundElevationFt, bfeFt, inputs, localPolicyBenchmark } = params;

  const hasLocalSample =
    localPolicyBenchmark &&
    localPolicyBenchmark.samplePolicyCount >= 5 &&
    typeof localPolicyBenchmark.averageAnnualPremium === 'number' &&
    localPolicyBenchmark.averageAnnualPremium >= 250;

  const zoneBaseline = getZoneBaseline(zoneCode);
  let baselineAnnualPremium = zoneBaseline;
  let baselineSource: 'openfema_local' | 'zone_benchmark' = 'zone_benchmark';
  let baselineSourceLabel = `Zone ${zoneCode.toUpperCase()} NFIP reference baseline`;

  if (hasLocalSample && localPolicyBenchmark.averageAnnualPremium) {
    const sampleBldg = localPolicyBenchmark.averageBuildingCoverage ?? 250000;
    const sampleCont = localPolicyBenchmark.averageContentsCoverage ?? 60000;
    const sampleCoverageWeight = Math.max(
      0.5,
      Math.min(1.4, (sampleBldg / 250000) * 0.8 + (sampleCont / 60000) * 0.2)
    );
    const normalizedLocal = localPolicyBenchmark.averageAnnualPremium / sampleCoverageWeight;
    baselineAnnualPremium = Math.round(normalizedLocal * 0.75 + zoneBaseline * 0.25);
    baselineSource = 'openfema_local';
    baselineSourceLabel = `OpenFEMA ${localPolicyBenchmark.scopeLabel} (${localPolicyBenchmark.samplePolicyCount} policies)`;
  }

  const buildingRatio = Math.max(50000, Math.min(250000, inputs.buildingCoverage)) / 250000;
  const contentsRatio = Math.max(0, Math.min(100000, inputs.contentsCoverage)) / 60000;
  const coverageFactor = Number(
    Math.max(0.35, Math.min(1.45, buildingRatio * 0.8 + contentsRatio * 0.2)).toFixed(3)
  );

  const effectiveFreeboardFt =
    groundElevationFt !== null && bfeFt !== null
      ? Math.round((groundElevationFt + inputs.firstFloorOffsetFt - bfeFt) * 10) / 10
      : null;

  const elevationFactor = getElevationFactor(effectiveFreeboardFt, inputs.firstFloorOffsetFt);
  const foundationFactor = getFoundationFactor(inputs.foundationType);
  const baseDeductibleFactor = getDeductibleFactor(inputs.deductible);

  const preMitigationAnnual =
    baselineAnnualPremium *
    coverageFactor *
    elevationFactor *
    foundationFactor *
    baseDeductibleFactor;

  const ventDiscountPct =
    inputs.foundationType === 'crawlspace' || inputs.foundationType === 'elevated' ? 0.12 : 0.08;
  const deductibleTo5000Factor = getDeductibleFactor(5000);
  const deductibleUpgradeSavings =
    inputs.deductible < 5000
      ? Math.max(
          0,
          Math.round(preMitigationAnnual * (1 - deductibleTo5000Factor / baseDeductibleFactor))
        )
      : 0;

  const ventSavings = Math.round(preMitigationAnnual * ventDiscountPct);
  const utilitySavings = Math.round(preMitigationAnnual * 0.07);
  const backflowSavings = Math.round(preMitigationAnnual * 0.04);

  const mitigationBreakdown: MitigationImpact[] = [
    {
      id: 'engineeredFloodVents',
      label: 'Install engineered flood vents',
      description: 'Relieves hydrostatic water pressure on foundation walls during a flood.',
      estimatedUpfrontCost: 2400,
      annualSavings: ventSavings,
      paybackYears: ventSavings > 0 ? Number((2400 / ventSavings).toFixed(1)) : null,
      enabled: inputs.mitigations.engineeredFloodVents,
    },
    {
      id: 'elevateUtilities',
      label: 'Elevate HVAC and water heater above BFE',
      description: 'Raising major mechanical equipment reduces severe storm repair costs.',
      estimatedUpfrontCost: 3200,
      annualSavings: utilitySavings,
      paybackYears: utilitySavings > 0 ? Number((3200 / utilitySavings).toFixed(1)) : null,
      enabled: inputs.mitigations.elevateUtilities,
    },
    {
      id: 'increaseDeductibleTo5000',
      label: 'Increase deductible to $5,000',
      description:
        inputs.deductible >= 5000
          ? 'Your selected deductible is already $5,000 or higher.'
          : 'Immediate annual savings with $0 upfront retrofit cost.',
      estimatedUpfrontCost: 0,
      annualSavings: deductibleUpgradeSavings,
      paybackYears: deductibleUpgradeSavings > 0 ? 0 : null,
      enabled: inputs.mitigations.increaseDeductibleTo5000,
    },
    {
      id: 'backflowValves',
      label: 'Install sewer backflow preventer valves',
      description: 'Helps stop stormwater and municipal backups during heavy rain events.',
      estimatedUpfrontCost: 1100,
      annualSavings: backflowSavings,
      paybackYears: backflowSavings > 0 ? Number((1100 / backflowSavings).toFixed(1)) : null,
      enabled: inputs.mitigations.backflowValves,
    },
  ];

  const rawMitigationSavings = mitigationBreakdown
    .filter((item) => item.enabled)
    .reduce((sum, item) => sum + item.annualSavings, 0);

  const totalMitigationSavings = Math.min(rawMitigationSavings, Math.round(preMitigationAnnual * 0.38));

  const effectiveDeductibleFactor =
    inputs.mitigations.increaseDeductibleTo5000 && inputs.deductible < 5000
      ? deductibleTo5000Factor
      : baseDeductibleFactor;

  const annualEstimateMid = Math.max(280, Math.round(preMitigationAnnual - totalMitigationSavings));
  const annualEstimateLow = Math.max(240, Math.round(annualEstimateMid * 0.88));
  const annualEstimateHigh = Math.round(annualEstimateMid * 1.14);
  const monthlyEstimateMid = Math.round(annualEstimateMid / 12);
  const mitigationFactor =
    preMitigationAnnual > 0 ? Number((annualEstimateMid / preMitigationAnnual).toFixed(3)) : 1;

  return {
    annualEstimateLow,
    annualEstimateMid,
    annualEstimateHigh,
    monthlyEstimateMid,
    baselineAnnualPremium,
    baselineSource,
    baselineSourceLabel,
    effectiveFreeboardFt,
    totalMitigationSavings,
    mitigationBreakdown,
    factorSummary: {
      coverageFactor,
      deductibleFactor: effectiveDeductibleFactor,
      elevationFactor,
      foundationFactor,
      mitigationFactor,
    },
    disclaimer: INSURANCE_DISCLAIMER,
  };
}
