import { GitCompareArrows, X } from 'lucide-react';
import type { PropertyComparisonItem } from '../types';
import {
  formatCurrency,
  formatFeet,
  formatSignedFeet,
  getRiskBadgeStyles,
} from '../utils/format';

interface CompareModalProps {
  isOpen: boolean;
  loading: boolean;
  error: string | null;
  comparisons: PropertyComparisonItem[];
  onClose: () => void;
}

export function CompareModal({
  isOpen,
  loading,
  error,
  comparisons,
  onClose,
}: CompareModalProps) {
  if (!isOpen) return null;

  const lowestPremium =
    comparisons.length > 0
      ? Math.min(...comparisons.map((c) => c.insuranceEstimate.annualEstimateMid))
      : null;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-brand-950 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <GitCompareArrows className="h-5 w-5 text-sky-300" />
            <div>
              <h2 id="compare-modal-title" className="text-base font-semibold">
                Compare Saved Homes
              </h2>
              <p className="text-xs text-sky-200">
                Side-by-side flood zone, elevation, estimated insurance, and neighborhood NFIP
                claims
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            className="rounded-lg p-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-64 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 gap-4 ${
                comparisons.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
              }`}
            >
              {comparisons.map((item) => {
                const { property, insuranceEstimate, localClaims, checklistProgress } = item;
                const badge = getRiskBadgeStyles(property.riskLevel);
                const isLowestCost =
                  lowestPremium !== null && insuranceEstimate.annualEstimateMid === lowestPremium;

                return (
                  <div
                    key={property.id}
                    className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="border-b border-slate-200 pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-xs font-bold ${badge.badge}`}
                        >
                          Zone {property.floodZone}
                        </span>
                        {isLowestCost && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Lowest Est. Cost
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-slate-900">{property.nickname}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">{property.address}</p>
                    </div>

                    <dl className="mt-3 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Lender Mandate</dt>
                        <dd className="font-semibold text-slate-900">
                          {property.sfha ? 'Required (SFHA)' : 'Optional'}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Ground Elevation</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">
                          {formatFeet(property.groundElevationFt)}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Base Flood Elevation</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">
                          {formatFeet(property.bfeFt)}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Effective Freeboard</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">
                          {formatSignedFeet(insuranceEstimate.effectiveFreeboardFt)}
                        </dd>
                      </div>

                      <div className="rounded-lg border border-brand-200 bg-brand-50/70 p-2.5">
                        <dt className="text-[11px] font-medium text-brand-800">
                          Estimated Annual NFIP
                        </dt>
                        <dd className="mt-0.5 text-base font-bold text-brand-950 tabular-nums">
                          {formatCurrency(insuranceEstimate.annualEstimateLow)} -{' '}
                          {formatCurrency(insuranceEstimate.annualEstimateHigh)}
                        </dd>
                        <p className="text-[11px] text-slate-600 tabular-nums">
                          Mid: {formatCurrency(insuranceEstimate.annualEstimateMid)}/yr (
                          {formatCurrency(insuranceEstimate.monthlyEstimateMid)}/mo)
                        </p>
                      </div>

                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Foundation</dt>
                        <dd className="font-semibold capitalize text-slate-900">
                          {property.insuranceInputs.foundationType}
                        </dd>
                      </div>

                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Local NFIP Claims</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">
                          {localClaims.historicalClaimCount} (avg{' '}
                          {formatCurrency(localClaims.averageTotalPayout)})
                        </dd>
                      </div>

                      <div className="flex items-center justify-between">
                        <dt className="text-slate-500">Preparedness</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums">
                          {checklistProgress.completed}/{checklistProgress.total} completed
                        </dd>
                      </div>
                    </dl>

                    {item.isFallback && (
                      <p className="mt-3 text-[10px] font-medium text-amber-700">
                        Includes Estimated / Fallback Data for local claims.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
