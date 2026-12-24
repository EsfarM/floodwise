import { useMemo, useState } from 'react';
import {
  CheckSquare,
  GitCompareArrows,
  Home,
  MapPin,
  Search,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { PublicUser, RiskLevel, SavedProperty } from '../types';
import { calculateInsuranceEstimate } from '../utils/estimator';
import { formatCurrency, formatFeet, getRiskBadgeStyles } from '../utils/format';

interface SidebarProps {
  user: PublicUser | null;
  properties: SavedProperty[];
  loadingProperties: boolean;
  selectedPropertyId: number | null;
  compareIds: number[];
  onSelectProperty: (property: SavedProperty) => void;
  onDeleteProperty: (property: SavedProperty) => void;
  onToggleCompare: (propertyId: number) => void;
  onOpenCompare: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onQuickDemo: () => void;
}

const FILTER_OPTIONS: Array<{ id: 'all' | RiskLevel; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'high', label: 'High' },
  { id: 'moderate', label: 'Moderate' },
  { id: 'low', label: 'Low' },
];

export function Sidebar({
  user,
  properties,
  loadingProperties,
  selectedPropertyId,
  compareIds,
  onSelectProperty,
  onDeleteProperty,
  onToggleCompare,
  onOpenCompare,
  onOpenAuth,
  onQuickDemo,
}: SidebarProps) {
  const [riskFilter, setRiskFilter] = useState<'all' | RiskLevel>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredProperties = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return properties.filter((prop) => {
      if (riskFilter !== 'all' && prop.riskLevel !== riskFilter) {
        return false;
      }
      if (!query) return true;
      return (
        prop.nickname.toLowerCase().includes(query) ||
        prop.address.toLowerCase().includes(query) ||
        prop.floodZone.toLowerCase().includes(query)
      );
    });
  }, [properties, riskFilter, searchTerm]);

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-white md:w-[340px] md:shrink-0">
      <div className="border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Home className="h-4 w-4 text-brand-600" />
            <h2 className="text-sm font-semibold text-slate-900">My Homes</h2>
            {user && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                {properties.length}
              </span>
            )}
          </div>

          {user && (
            <button
              type="button"
              onClick={onOpenCompare}
              disabled={compareIds.length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              Compare ({compareIds.length})
            </button>
          )}
        </div>

        {user && (
          <>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter saved homes or zones..."
                aria-label="Filter saved homes"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none transition focus:border-brand-500 focus:bg-white"
              />
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Risk level filter">
              {FILTER_OPTIONS.map((option) => {
                const active = riskFilter === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setRiskFilter(option.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-brand-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {!user ? (
          <div className="rounded-xl border border-brand-200 bg-gradient-to-b from-brand-50 to-white p-4">
            <p className="text-sm font-semibold text-brand-950">
              Save homes, compare flood costs, and track storm readiness
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Click anywhere on the map or search an address right away for a free Home Risk Report.
              Sign in or try the 1-click demo account to explore 5 saved US properties.
            </p>
            <button
              type="button"
              onClick={onQuickDemo}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
            >
              <Sparkles className="h-4 w-4" />
              Try Demo Account (5 Homes)
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Create Free Homeowner Account
            </button>
          </div>
        ) : loadingProperties ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : filteredProperties.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center">
            <MapPin className="mx-auto h-6 w-6 text-slate-400" />
            <p className="mt-2 text-xs font-semibold text-slate-700">No matching saved homes</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Adjust your filter or click anywhere on the map to inspect and save a property.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredProperties.map((prop) => {
              const badge = getRiskBadgeStyles(prop.riskLevel);
              const isSelected = prop.id === selectedPropertyId;
              const isChecked = compareIds.includes(prop.id);
              const quickEstimate = calculateInsuranceEstimate({
                zoneCode: prop.floodZone,
                groundElevationFt: prop.groundElevationFt,
                bfeFt: prop.bfeFt,
                inputs: prop.insuranceInputs,
              });
              const doneChecklist = prop.checklistState.filter((i) => i.completed).length;

              return (
                <div
                  key={prop.id}
                  className={`group rounded-xl border p-3 transition ${
                    isSelected
                      ? 'border-brand-500 bg-brand-50/50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectProperty(prop)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badge.badge}`}
                        >
                          Zone {prop.floodZone}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {prop.nickname}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500">{prop.address}</p>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleCompare(prop.id)}
                        title={
                          isChecked
                            ? 'Remove from comparison'
                            : compareIds.length >= 3
                              ? 'You can compare up to 3 homes'
                              : 'Select to compare'
                        }
                        disabled={!isChecked && compareIds.length >= 3}
                        className="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-brand-600 disabled:opacity-40"
                        aria-label={`Compare ${prop.nickname}`}
                      >
                        {isChecked ? (
                          <CheckSquare className="h-4 w-4 text-brand-600" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteProperty(prop)}
                        title="Remove saved home"
                        className="rounded p-1 text-slate-400 opacity-70 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                        aria-label={`Delete ${prop.nickname}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectProperty(prop)}
                    className="mt-2.5 grid w-full grid-cols-3 gap-1.5 border-t border-slate-100 pt-2 text-left text-[11px]"
                  >
                    <div>
                      <span className="block text-[10px] text-slate-400">Est. Annual</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {formatCurrency(quickEstimate.annualEstimateMid)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Ground Elev</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {formatFeet(prop.groundElevationFt)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">Checklist</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {doneChecklist}/{prop.checklistState.length}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {user && compareIds.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600">
          {compareIds.length < 2
            ? 'Select 1 more home to unlock side-by-side comparison.'
            : `${compareIds.length} homes selected. Click Compare to view side by side.`}
        </div>
      )}
    </aside>
  );
}
