import { describe, expect, it } from 'vitest';
import { createDefaultInsuranceInputs } from '../src/db/seed.js';
import {
  estimateFloodInsurance,
  INSURANCE_DISCLAIMER,
} from '../src/services/insuranceEstimator.js';

describe('Flood insurance cost estimator math', () => {
  it('lowers premiums with positive freeboard and raises them below BFE', () => {
    const inputs = createDefaultInsuranceInputs({ firstFloorOffsetFt: 1 });

    const belowBfe = estimateFloodInsurance({
      zoneCode: 'AE',
      groundElevationFt: 9.0,
      bfeFt: 13.0,
      inputs,
    });

    const aboveBfe = estimateFloodInsurance({
      zoneCode: 'AE',
      groundElevationFt: 15.0,
      bfeFt: 13.0,
      inputs,
    });

    expect(belowBfe.effectiveFreeboardFt).toBe(-3);
    expect(aboveBfe.effectiveFreeboardFt).toBe(3);
    expect(belowBfe.annualEstimateMid).toBeGreaterThan(aboveBfe.annualEstimateMid);
    expect(aboveBfe.annualEstimateLow).toBeLessThan(aboveBfe.annualEstimateMid);
    expect(aboveBfe.annualEstimateHigh).toBeGreaterThan(aboveBfe.annualEstimateMid);
    expect(aboveBfe.disclaimer).toBe(INSURANCE_DISCLAIMER);
  });

  it('calculates mitigation savings and payback periods accurately', () => {
    const baseInputs = createDefaultInsuranceInputs({
      deductible: 2000,
      foundationType: 'crawlspace',
    });

    const withoutMitigations = estimateFloodInsurance({
      zoneCode: 'AE',
      groundElevationFt: 10,
      bfeFt: 12,
      inputs: baseInputs,
    });

    const withMitigations = estimateFloodInsurance({
      zoneCode: 'AE',
      groundElevationFt: 10,
      bfeFt: 12,
      inputs: {
        ...baseInputs,
        mitigations: {
          engineeredFloodVents: true,
          elevateUtilities: true,
          increaseDeductibleTo5000: true,
          backflowValves: false,
        },
      },
    });

    expect(withMitigations.totalMitigationSavings).toBeGreaterThan(0);
    expect(withMitigations.annualEstimateMid).toBeLessThan(withoutMitigations.annualEstimateMid);

    const deductibleItem = withMitigations.mitigationBreakdown.find(
      (item) => item.id === 'increaseDeductibleTo5000'
    );
    expect(deductibleItem?.annualSavings).toBeGreaterThan(0);
    expect(deductibleItem?.paybackYears).toBe(0);

    const ventItem = withMitigations.mitigationBreakdown.find(
      (item) => item.id === 'engineeredFloodVents'
    );
    expect(ventItem?.paybackYears).toBeGreaterThan(0);
  });

  it('uses OpenFEMA local policy baseline when sample size is sufficient', () => {
    const inputs = createDefaultInsuranceInputs();

    const localEstimate = estimateFloodInsurance({
      zoneCode: 'AE',
      groundElevationFt: 12,
      bfeFt: 12,
      inputs,
      localPolicyBenchmark: {
        samplePolicyCount: 42,
        averageAnnualPremium: 2600,
        averageBuildingCoverage: 250000,
        averageContentsCoverage: 60000,
        scopeLabel: 'ZIP 77550',
      },
    });

    const sparseEstimate = estimateFloodInsurance({
      zoneCode: 'AE',
      groundElevationFt: 12,
      bfeFt: 12,
      inputs,
      localPolicyBenchmark: {
        samplePolicyCount: 2,
        averageAnnualPremium: 2600,
        averageBuildingCoverage: 250000,
        averageContentsCoverage: 60000,
        scopeLabel: 'ZIP 77550',
      },
    });

    expect(localEstimate.baselineSource).toBe('openfema_local');
    expect(sparseEstimate.baselineSource).toBe('zone_benchmark');
    expect(localEstimate.baselineAnnualPremium).toBeGreaterThan(sparseEstimate.baselineAnnualPremium);
  });

  it('prices elevated foundation lower than slab on grade', () => {
    const slab = estimateFloodInsurance({
      zoneCode: 'VE',
      groundElevationFt: 6,
      bfeFt: 12,
      inputs: createDefaultInsuranceInputs({ foundationType: 'slab' }),
    });

    const elevated = estimateFloodInsurance({
      zoneCode: 'VE',
      groundElevationFt: 6,
      bfeFt: 12,
      inputs: createDefaultInsuranceInputs({ foundationType: 'elevated' }),
    });

    expect(elevated.annualEstimateMid).toBeLessThan(slab.annualEstimateMid);
  });
});
