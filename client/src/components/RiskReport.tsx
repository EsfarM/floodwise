import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  CloudLightning,
  Database,
  Mountain,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ChecklistItem,
  InsuranceInputs,
  PublicUser,
  RiskAssessment,
  SavedProperty,
} from '../types';
import { defaultChecklist, defaultInsuranceInputs } from '../utils/estimator';
import { formatCurrency, formatFeet, formatSignedFeet, getRiskBadgeStyles } from '../utils/format';
import { InsuranceEstimator } from './InsuranceEstimator';

interface RiskReportProps {
  assessment: RiskAssessment | null;
  loading: boolean;
  error: string | null;
  user: PublicUser | null;
  savedProperty: SavedProperty | null;
  onClose: () => void;
  onSaveProperty: (payload: {
    nickname: string;
    notes: string;
    insuranceInputs: InsuranceInputs;
    checklistState: ChecklistItem[];
  }) => Promise<void>;
  onUpdateProperty: (
    propertyId: number,
    payload: {
      nickname?: string;
      notes?: string;
      insuranceInputs?: InsuranceInputs;
      checklistState?: ChecklistItem[];
    }
  ) => Promise<void>;
  onOpenAuth: () => void;
  onQuickDemo: () => void;
}

type ReportTab = 'overview' | 'insurance' | 'history';

export function RiskReport({
  assessment,
  loading,
  error,
  user,
  savedProperty,
  onClose,
  onSaveProperty,
  onUpdateProperty,
  onOpenAuth,
  onQuickDemo,
}: RiskReportProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [nickname, setNickname] = useState('');
  const [notes, setNotes] = useState('');
  const [insuranceInputs, setInsuranceInputs] = useState<InsuranceInputs>(defaultInsuranceInputs());
  const [checklist, setChecklist] = useState<ChecklistItem[]>(defaultChecklist());
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    if (savedProperty) {
      setNickname(savedProperty.nickname);
      setNotes(savedProperty.notes);
      setInsuranceInputs(savedProperty.insuranceInputs);
      setChecklist(savedProperty.checklistState);
    } else if (assessment) {
      const shortName = assessment.location.address.split(',')[0]?.trim() || 'Checked Home';
      setNickname(shortName.slice(0, 60));
      setNotes('');
      setInsuranceInputs(defaultInsuranceInputs());
      setChecklist(defaultChecklist());
    }
    setSaveMessage(null);
  }, [savedProperty, assessment]);

  if (!loading && !assessment && !error) {
    return null;
  }

  const handleSaveOrUpdate = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      if (savedProperty) {
        await onUpdateProperty(savedProperty.id, {
          nickname: nickname.trim() || savedProperty.nickname,
          notes,
          insuranceInputs,
          checklistState: checklist,
        });
        setSaveMessage('Property details updated.');
      } else {
        await onSaveProperty({
          nickname: nickname.trim() || 'My Saved Home',
          notes,
          insuranceInputs,
          checklistState: checklist,
        });
        setSaveMessage('Home saved to My Homes.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleChecklistItem = async (itemId: string) => {
    const nextChecklist = checklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    setChecklist(nextChecklist);
    if (savedProperty && user) {
      await onUpdateProperty(savedProperty.id, { checklistState: nextChecklist });
    }
  };

  const handleSaveInsuranceScenario = async () => {
    if (!savedProperty) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      await onUpdateProperty(savedProperty.id, { insuranceInputs });
      setSaveMessage('Insurance scenario saved.');
    } finally {
      setSaving(false);
    }
  };

  const badge = assessment ? getRiskBadgeStyles(assessment.floodZone.riskLevel) : null;
  const completedChecklistCount = checklist.filter((item) => item.completed).length;

  return (
    <section
      aria-label="Home Risk Report"
      className="z-[700] flex h-full w-full flex-col border-l border-slate-200 bg-slate-50 shadow-2xl md:w-[460px] md:shrink-0"
    >
      <div className="border-b border-slate-200 bg-white px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                Home Risk Report
              </span>
              {assessment && badge && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${badge.badge}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                  Zone {assessment.floodZone.zoneCode} ({badge.shortLabel})
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-sm font-bold text-slate-900">
              {loading
                ? 'Analyzing federal flood data...'
                : savedProperty?.nickname ?? assessment?.location.address ?? 'Location Report'}
            </h2>
            {assessment && (
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {assessment.location.address} ({assessment.location.latitude.toFixed(4)},{' '}
                {assessment.location.longitude.toFixed(4)})
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Home Risk Report"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {assessment?.anyFallbackUsed && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
            <Database className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              Estimated / Fallback Data: one or more upstream government feeds were unavailable.
            </span>
          </div>
        )}

        {assessment && (
          <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`rounded-md py-1.5 transition ${
                activeTab === 'overview'
                  ? 'bg-white text-brand-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('insurance')}
              className={`rounded-md py-1.5 transition ${
                activeTab === 'insurance'
                  ? 'bg-white text-brand-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Insurance & ROI
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`rounded-md py-1.5 transition ${
                activeTab === 'history'
                  ? 'bg-white text-brand-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              History & Plan
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-5">
        {loading ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-32 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-40 animate-pulse rounded-xl bg-slate-200" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
            <p className="font-semibold">Unable to complete risk lookup</p>
            <p className="mt-1">{error}</p>
          </div>
        ) : assessment ? (
          <>
            {assessment.weatherAlerts.alerts.length > 0 ? (
              <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-3.5">
                <div className="flex items-start gap-2.5">
                  <CloudLightning className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-rose-800">
                      Active NWS Weather Alert: {assessment.weatherAlerts.alerts[0].event}
                    </p>
                    <p className="mt-0.5 text-[11px] text-rose-700">
                      {assessment.weatherAlerts.alerts[0].headline}
                    </p>
                    {assessment.weatherAlerts.alerts[0].instruction && (
                      <p className="mt-1.5 text-[11px] font-medium text-rose-800">
                        Guidance: {assessment.weatherAlerts.alerts[0].instruction.slice(0, 180)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-800">
                <span className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  No active NWS flood or severe weather alerts
                </span>
                <span className="text-[10px] text-emerald-700">
                  {assessment.weatherAlerts.isFallback ? 'Fallback' : 'NWS Live'}
                </span>
              </div>
            )}

            {activeTab === 'overview' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                      <ShieldAlert className="h-4 w-4 text-brand-600" />
                      FEMA Flood Zone
                    </h3>
                    <span className="text-[10px] font-medium text-slate-400">
                      {assessment.floodZone.sourceLabel}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xl font-bold text-slate-900">
                        Zone {assessment.floodZone.zoneCode}
                      </p>
                      <p className="text-xs font-medium text-slate-600">
                        {assessment.floodZone.riskLabel}
                      </p>
                    </div>
                    <span
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        assessment.floodZone.sfha
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {assessment.floodZone.sfha ? 'Insurance Required (SFHA)' : 'Not Mandatory (Non-SFHA)'}
                    </span>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600">
                    {assessment.floodZone.plainEnglishSummary}
                  </p>
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                    {assessment.floodZone.lenderRequirement}
                  </p>

                  {(assessment.floodZone.firmPanel || assessment.floodZone.effectiveDate) && (
                    <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                      {assessment.floodZone.firmPanel && (
                        <span>FIRM Panel: {assessment.floodZone.firmPanel}</span>
                      )}
                      {assessment.floodZone.effectiveDate && (
                        <span>Map Effective: {assessment.floodZone.effectiveDate}</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                      <Mountain className="h-4 w-4 text-brand-600" />
                      Ground Elevation vs. Base Flood Elevation
                    </h3>
                    <span className="text-[10px] font-medium text-slate-400">
                      {assessment.elevation.isFallback ? 'Fallback' : 'USGS 3DEP'}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                      <span className="block text-[10px] font-medium text-slate-500">
                        Ground Elevation
                      </span>
                      <span className="mt-0.5 block text-sm font-bold text-slate-900 tabular-nums">
                        {formatFeet(assessment.elevation.groundElevationFt)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5 text-center">
                      <span className="block text-[10px] font-medium text-slate-500">
                        FEMA BFE
                      </span>
                      <span className="mt-0.5 block text-sm font-bold text-slate-900 tabular-nums">
                        {formatFeet(assessment.elevation.bfeFt)}
                      </span>
                    </div>
                    <div
                      className={`rounded-lg p-2.5 text-center ${
                        assessment.elevation.freeboardStatus === 'above'
                          ? 'bg-emerald-50 text-emerald-800'
                          : assessment.elevation.freeboardStatus === 'below'
                            ? 'bg-rose-50 text-rose-800'
                            : 'bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="block text-[10px] font-medium opacity-80">Freeboard</span>
                      <span className="mt-0.5 block text-sm font-bold tabular-nums">
                        {formatSignedFeet(assessment.elevation.freeboardFt)}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600">
                    {assessment.elevation.plainEnglishExplanation}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-3 flex items-center gap-2">
                    {savedProperty ? (
                      <BookmarkCheck className="h-4 w-4 text-brand-600" />
                    ) : (
                      <BookmarkPlus className="h-4 w-4 text-brand-600" />
                    )}
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                      {savedProperty ? 'Saved Home Details' : 'Save Home to Dashboard'}
                    </h3>
                  </div>

                  {!user ? (
                    <div className="rounded-lg bg-brand-50 p-3">
                      <p className="text-xs text-slate-700">
                        Sign in or use the 1-click demo account to bookmark this home, store custom
                        insurance scenarios, and track preparedness steps.
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={onQuickDemo}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-700"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Try Demo Account
                        </button>
                        <button
                          type="button"
                          onClick={onOpenAuth}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          Sign In
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="property-nickname"
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          Home Nickname
                        </label>
                        <input
                          id="property-nickname"
                          type="text"
                          value={nickname}
                          onChange={(e) => setNickname(e.target.value)}
                          placeholder="e.g. Primary Home, Beach Rental"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="property-notes"
                          className="mb-1 block text-xs font-medium text-slate-700"
                        >
                          Homeowner Notes
                        </label>
                        <textarea
                          id="property-notes"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Add notes on foundation height, drainage, or quotes..."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                        />
                      </div>

                      {saveMessage && (
                        <p className="text-xs font-medium text-emerald-700">{saveMessage}</p>
                      )}

                      <button
                        type="button"
                        onClick={handleSaveOrUpdate}
                        disabled={saving}
                        className="w-full rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
                      >
                        {saving
                          ? 'Saving...'
                          : savedProperty
                            ? 'Update Saved Home'
                            : 'Save Home'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'insurance' && (
              <InsuranceEstimator
                zoneCode={assessment.floodZone.zoneCode}
                groundElevationFt={assessment.elevation.groundElevationFt}
                bfeFt={assessment.floodZone.bfeFt}
                localPolicyBenchmark={assessment.openFema.policies}
                inputs={insuranceInputs}
                onChange={setInsuranceInputs}
                canSaveScenario={Boolean(user && savedProperty)}
                savingScenario={saving}
                onSaveScenario={handleSaveInsuranceScenario}
              />
            )}

            {activeTab === 'history' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                      Neighborhood NFIP Claims History
                    </h3>
                    <span className="text-[10px] font-medium text-slate-400">
                      {assessment.openFema.claims.scopeLabel}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <span className="block text-[10px] font-medium text-slate-500">
                        Sample Historical Claims
                      </span>
                      <span className="mt-0.5 block text-base font-bold text-slate-900 tabular-nums">
                        {assessment.openFema.claims.historicalClaimCount}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Latest claim year:{' '}
                        {assessment.openFema.claims.mostRecentClaimYear ?? 'N/A'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <span className="block text-[10px] font-medium text-slate-500">
                        Avg. Claim Payout
                      </span>
                      <span className="mt-0.5 block text-base font-bold text-slate-900 tabular-nums">
                        {formatCurrency(assessment.openFema.claims.averageTotalPayout)}
                      </span>
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        Bldg {formatCurrency(assessment.openFema.claims.averageBuildingPayout)} +
                        Cont {formatCurrency(assessment.openFema.claims.averageContentsPayout)}
                      </span>
                    </div>
                  </div>

                  {assessment.openFema.policies.averageAnnualPremium !== null && (
                    <div className="mt-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-600">
                      Local NFIP sample ({assessment.openFema.policies.samplePolicyCount} policies):
                      average annual premium{' '}
                      <strong className="text-slate-900 tabular-nums">
                        {formatCurrency(assessment.openFema.policies.averageAnnualPremium)}
                      </strong>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                    <Calendar className="h-4 w-4 text-brand-600" />
                    Federal Disaster Timeline
                  </h3>

                  {assessment.openFema.disasters.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      No recent flood or hurricane disaster declarations found for this area.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {assessment.openFema.disasters.map((disaster) => (
                        <li
                          key={disaster.disasterNumber}
                          className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-800">
                              {disaster.incidentType}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                              {disaster.declarationDate}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-800">
                            DR-{disaster.disasterNumber}: {disaster.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {disaster.designatedArea} ({disaster.state})
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
                      <ClipboardCheck className="h-4 w-4 text-emerald-600" />
                      Flood Preparedness Checklist
                    </h3>
                    <span className="text-xs font-semibold text-brand-700 tabular-nums">
                      {completedChecklistCount}/{checklist.length} done
                    </span>
                  </div>

                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{
                        width: `${
                          checklist.length > 0
                            ? Math.round((completedChecklistCount / checklist.length) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                  <div className="mt-3 space-y-2">
                    {checklist.map((item) => (
                      <label
                        key={item.id}
                        className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-100 px-2.5 py-2 text-xs transition hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={() => handleToggleChecklistItem(item.id)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span
                          className={
                            item.completed ? 'text-slate-400 line-through' : 'text-slate-700'
                          }
                        >
                          {item.title}
                        </span>
                      </label>
                    ))}
                  </div>

                  {!savedProperty && (
                    <p className="mt-2.5 text-[11px] text-slate-500">
                      Save this home on the Overview tab to store checklist progress in your
                      account.
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
