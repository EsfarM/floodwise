import { useMemo } from 'react';
import { Calculator, CheckCircle2, Info, Save, Shield, TrendingDown } from 'lucide-react';
import type {
  FoundationType,
  InsuranceInputs,
  MitigationOptions,
  NfipPolicyBenchmark,
} from '../types';
import { calculateInsuranceEstimate } from '../utils/estimator';
import { formatCurrency, formatSignedFeet } from '../utils/format';

interface InsuranceEstimatorProps {
  zoneCode: string;
  groundElevationFt: number | null;
  bfeFt: number | null;
  localPolicyBenchmark?: NfipPolicyBenchmark | null;
  inputs: InsuranceInputs;
  onChange: (nextInputs: InsuranceInputs) => void;
  canSaveScenario?: boolean;
  savingScenario?: boolean;
  onSaveScenario?: () => void;
}

const DEDUCTIBLE_OPTIONS = [1250, 2000, 5000, 10000];
const FOUNDATION_OPTIONS: Array<{ id: FoundationType; label: string; hint: string }> = [
  { id: 'slab', label: 'Slab', hint: 'At grade' },
  { id: 'crawlspace', label: 'Crawlspace', hint: 'Raised piers' },
  { id: 'elevated', label: 'Elevated', hint: 'Pilings / stilts' },
];

export function InsuranceEstimator({
  zoneCode,
  groundElevationFt,
  bfeFt,
  localPolicyBenchmark,
  inputs,
  onChange,
  canSaveScenario = false,
  savingScenario = false,
  onSaveScenario,
}: InsuranceEstimatorProps) {
  const estimate = useMemo(
    () =>
      calculateInsuranceEstimate({
        zoneCode,
        groundElevationFt,
        bfeFt,
        inputs,
        localPolicyBenchmark,
      }),
    [zoneCode, groundElevationFt, bfeFt, inputs, localPolicyBenchmark]
  );

  const updateField = <K extends keyof InsuranceInputs>(key: K, value: InsuranceInputs[K]) => {
    onChange({
      ...inputs,
      [key]: value,
    });
  };

  const toggleMitigation = (key: keyof MitigationOptions) => {
    onChange({
      ...inputs,
      mitigations: {
        ...inputs.mitigations,
        [key]: !inputs.mitigations[key],
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-brand-200 bg-gradient-to-br from-brand-950 to-brand-800 p-4 text-white shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-200">
            <Calculator className="h-3.5 w-3.5" />
            Estimated NFIP Flood Insurance
          </span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-sky-100">
            {estimate.baselineSource === 'openfema_local' ? 'OpenFEMA Local Base' : 'Zone Baseline'}
          </span>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-3">
          <div>
            <p
              className="text-2xl font-bold tracking-tight tabular-nums"
              data-testid="annual-estimate-range"
            >
              {formatCurrency(estimate.annualEstimateLow)} -{' '}
              {formatCurrency(estimate.annualEstimateHigh)}
              <span className="text-xs font-normal text-sky-200"> /yr</span>
            </p>
            <p className="mt-0.5 text-xs text-sky-200">
              Midpoint: <strong className="text-white tabular-nums">{formatCurrency(estimate.annualEstimateMid)}/yr</strong> (about{' '}
              <strong className="text-white tabular-nums">{formatCurrency(estimate.monthlyEstimateMid)}/mo</strong>)
            </p>
          </div>
        </div>

        {estimate.totalMitigationSavings > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-100">
            <TrendingDown className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>
              Selected upgrades save an estimated{' '}
              <strong className="tabular-nums">{formatCurrency(estimate.totalMitigationSavings)}/yr</strong>
            </span>
          </div>
        )}

        <p className="mt-2.5 text-[11px] text-sky-200/90">
          Baseline: {estimate.baselineSourceLabel} ({formatCurrency(estimate.baselineAnnualPremium)}/yr)
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="building-coverage-slider" className="font-semibold text-slate-800">
              Building Coverage (NFIP cap $250k)
            </label>
            <span className="font-bold text-brand-700 tabular-nums">
              {formatCurrency(inputs.buildingCoverage)}
            </span>
          </div>
          <input
            id="building-coverage-slider"
            type="range"
            min={50000}
            max={250000}
            step={5000}
            value={inputs.buildingCoverage}
            onChange={(e) => updateField('buildingCoverage', Number(e.target.value))}
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-brand-600"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-400 tabular-nums">
            <span>$50k</span>
            <span>$150k</span>
            <span>$250k</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="contents-coverage-slider" className="font-semibold text-slate-800">
              Personal Contents Coverage (cap $100k)
            </label>
            <span className="font-bold text-brand-700 tabular-nums">
              {formatCurrency(inputs.contentsCoverage)}
            </span>
          </div>
          <input
            id="contents-coverage-slider"
            type="range"
            min={0}
            max={100000}
            step={5000}
            value={inputs.contentsCoverage}
            onChange={(e) => updateField('contentsCoverage', Number(e.target.value))}
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-brand-600"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-400 tabular-nums">
            <span>$0</span>
            <span>$50k</span>
            <span>$100k</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="first-floor-offset-slider" className="font-semibold text-slate-800">
              First-Floor Height Offset (vs. ground)
            </label>
            <span className="font-bold text-brand-700 tabular-nums">
              {formatSignedFeet(inputs.firstFloorOffsetFt)}
              {estimate.effectiveFreeboardFt !== null && (
                <span className="ml-1.5 font-normal text-slate-500">
                  (Freeboard {formatSignedFeet(estimate.effectiveFreeboardFt)})
                </span>
              )}
            </span>
          </div>
          <input
            id="first-floor-offset-slider"
            type="range"
            min={-2}
            max={6}
            step={0.5}
            value={inputs.firstFloorOffsetFt}
            onChange={(e) => updateField('firstFloorOffsetFt', Number(e.target.value))}
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-brand-600"
          />
          <div className="mt-1 flex justify-between text-[10px] text-slate-400 tabular-nums">
            <span>-2 ft (basement)</span>
            <span>+1 ft</span>
            <span>+6 ft (elevated)</span>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate-800">Deductible</p>
          <div className="grid grid-cols-4 gap-1.5">
            {DEDUCTIBLE_OPTIONS.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => updateField('deductible', amount)}
                className={`rounded-lg border px-2 py-1.5 text-xs font-semibold tabular-nums transition ${
                  inputs.deductible === amount
                    ? 'border-brand-600 bg-brand-50 text-brand-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                {formatCurrency(amount)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate-800">Foundation Type</p>
          <div className="grid grid-cols-3 gap-1.5">
            {FOUNDATION_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => updateField('foundationType', option.id)}
                className={`rounded-lg border px-2 py-2 text-center transition ${
                  inputs.foundationType === option.id
                    ? 'border-brand-600 bg-brand-50 text-brand-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <span className="block text-xs font-semibold">{option.label}</span>
                <span className="block text-[10px] text-slate-500">{option.hint}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-600" />
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            Mitigation What-If Simulator (ROI)
          </h4>
        </div>

        <div className="space-y-2.5">
          {estimate.mitigationBreakdown.map((item) => (
            <label
              key={item.id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 transition ${
                item.enabled
                  ? 'border-emerald-300 bg-emerald-50/60'
                  : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
              }`}
            >
              <input
                type="checkbox"
                checked={item.enabled}
                onChange={() => toggleMitigation(item.id)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{item.label}</span>
                  <span className="shrink-0 text-xs font-bold text-emerald-700 tabular-nums">
                    {item.annualSavings > 0 ? `-${formatCurrency(item.annualSavings)}/yr` : '$0/yr'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">{item.description}</p>
                <div className="mt-1 flex flex-wrap gap-3 text-[10px] font-medium text-slate-500 tabular-nums">
                  <span>Est. cost: {formatCurrency(item.estimatedUpfrontCost)}</span>
                  <span>
                    Payback:{' '}
                    {item.paybackYears === 0
                      ? 'Immediate'
                      : item.paybackYears !== null
                        ? `~${item.paybackYears} yrs`
                        : 'N/A'}
                  </span>
                </div>
              </div>
            </label>
          ))}
        </div>

        {canSaveScenario && onSaveScenario && (
          <button
            type="button"
            onClick={onSaveScenario}
            disabled={savingScenario}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
          >
            {savingScenario ? (
              'Saving Scenario...'
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Save Insurance Scenario to Property
              </>
            )}
          </button>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>{estimate.disclaimer}</p>
      </div>

      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
        <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
        <span>
          Multipliers: Coverage {estimate.factorSummary.coverageFactor}x, Elevation{' '}
          {estimate.factorSummary.elevationFactor}x, Foundation{' '}
          {estimate.factorSummary.foundationFactor}x, Deductible{' '}
          {estimate.factorSummary.deductibleFactor}x
        </span>
      </div>
    </div>
  );
}
