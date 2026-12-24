import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Search,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api } from './api/client';
import { AuthModal } from './components/AuthModal';
import { CompareModal } from './components/CompareModal';
import { LayerControl } from './components/LayerControl';
import { MapView } from './components/MapView';
import { RiskReport } from './components/RiskReport';
import { Sidebar } from './components/Sidebar';
import { useAuth } from './context/AuthContext';
import type {
  BasemapId,
  ChecklistItem,
  GeocodeResult,
  InsuranceInputs,
  LayerVisibility,
  PropertyComparisonItem,
  RiskAssessment,
  SavedProperty,
} from './types';

function FloodWiseLogo() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="h-8 w-8 shrink-0"
      aria-hidden="true"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="36" height="36" rx="9" fill="#0f2837" />
      <path
        d="M18 6L28 10.5V17.5C28 23.6 23.7 28.4 18 30C12.3 28.4 8 23.6 8 17.5V10.5L18 6Z"
        fill="#1d86ab"
        fillOpacity="0.28"
        stroke="#78c5dc"
        strokeWidth="1.75"
      />
      <path
        d="M11 19.5C13 17.8 15 17.8 17 19.5C19 21.2 21 21.2 23 19.5C24 18.7 24.8 18.4 25.5 18.4"
        stroke="#38bdf8"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M12.5 23.8C14.3 22.3 16.2 22.3 18 23.8C19.8 25.3 21.7 25.3 23.5 23.8"
        stroke="#e0f2fe"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function App() {
  const { user, loginDemo, logout } = useAuth();

  const [savedProperties, setSavedProperties] = useState<SavedProperty[]>([]);
  const [loadingProperties, setLoadingProperties] = useState(false);

  const [basemap, setBasemap] = useState<BasemapId>('street');
  const [layers, setLayers] = useState<LayerVisibility>({
    floodHazardZones: true,
    baseFloodElevations: false,
    firmPanels: false,
    savedHomes: true,
  });

  const [selectedPropertyId, setSelectedPropertyId] = useState<number | null>(null);
  const [activePoint, setActivePoint] = useState<{ lat: number; lng: number; label?: string } | null>(
    null
  );
  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);

  const [assessment, setAssessment] = useState<RiskAssessment | null>(null);
  const [loadingRisk, setLoadingRisk] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparisons, setComparisons] = useState<PropertyComparisonItem[]>([]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 3500);
  }, []);

  const refreshProperties = useCallback(async () => {
    if (!user) {
      setSavedProperties([]);
      setCompareIds([]);
      return;
    }
    setLoadingProperties(true);
    try {
      const res = await api.properties.list();
      setSavedProperties(res.properties);
    } catch {
      setSavedProperties([]);
    } finally {
      setLoadingProperties(false);
    }
  }, [user]);

  useEffect(() => {
    refreshProperties();
  }, [refreshProperties]);

  // Close search dropdown on outside click.
  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Debounced address geocoding.
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.risk.geocode(trimmed);
        setSearchResults(res.results);
        setShowDropdown(true);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 380);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const runRiskLookup = useCallback(
    async (params: {
      lat: number;
      lng: number;
      address?: string;
      zip?: string | null;
      state?: string | null;
      county?: string | null;
      propertyId?: number | null;
      zoom?: number;
    }) => {
      setSelectedPropertyId(params.propertyId ?? null);
      setActivePoint({ lat: params.lat, lng: params.lng, label: params.address });
      if (params.zoom) {
        setFlyToTarget({
          lat: params.lat,
          lng: params.lng,
          zoom: params.zoom,
          nonce: Date.now(),
        });
      }

      setLoadingRisk(true);
      setRiskError(null);
      try {
        const result = await api.risk.lookup({
          lat: params.lat,
          lng: params.lng,
          address: params.address,
          zip: params.zip,
          state: params.state,
          county: params.county,
        });
        setAssessment(result);
      } catch (err) {
        setRiskError(err instanceof Error ? err.message : 'Risk lookup failed.');
        setAssessment(null);
      } finally {
        setLoadingRisk(false);
      }
    },
    []
  );

  const handleSelectProperty = useCallback(
    (property: SavedProperty) => {
      setMobileSidebarOpen(false);
      runRiskLookup({
        lat: property.latitude,
        lng: property.longitude,
        address: property.address,
        zip: property.zipCode,
        state: property.stateCode,
        county: property.countyName,
        propertyId: property.id,
        zoom: 14,
      });
    },
    [runRiskLookup]
  );

  const handleSelectGeocode = (item: GeocodeResult) => {
    setShowDropdown(false);
    setSearchQuery(item.displayName);
    runRiskLookup({
      lat: item.latitude,
      lng: item.longitude,
      address: item.displayName,
      zip: item.zipCode,
      state: item.stateCode,
      county: item.countyName,
      propertyId: null,
      zoom: 14,
    });
  };

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      runRiskLookup({ lat, lng, propertyId: null });
    },
    [runRiskLookup]
  );

  const handleToggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleQuickDemo = async () => {
    try {
      await loginDemo();
      showToast('Signed into Demo Account with 5 saved US properties.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not start demo session.');
    }
  };

  const handleSaveProperty = async (payload: {
    nickname: string;
    notes: string;
    insuranceInputs: InsuranceInputs;
    checklistState: ChecklistItem[];
  }) => {
    if (!assessment) return;
    const res = await api.properties.create({
      nickname: payload.nickname,
      address: assessment.location.address,
      zipCode: assessment.location.zipCode,
      stateCode: assessment.location.stateCode,
      countyName: assessment.location.countyName,
      latitude: assessment.location.latitude,
      longitude: assessment.location.longitude,
      floodZone: assessment.floodZone.zoneCode,
      riskLevel: assessment.floodZone.riskLevel,
      sfha: assessment.floodZone.sfha,
      bfeFt: assessment.floodZone.bfeFt,
      groundElevationFt: assessment.elevation.groundElevationFt,
      freeboardFt: assessment.elevation.freeboardFt,
      notes: payload.notes,
      insuranceInputs: payload.insuranceInputs,
      checklistState: payload.checklistState,
    });
    setSavedProperties((prev) => [res.property, ...prev]);
    setSelectedPropertyId(res.property.id);
    showToast(`Saved "${res.property.nickname}" to My Homes.`);
  };

  const handleUpdateProperty = async (
    propertyId: number,
    payload: {
      nickname?: string;
      notes?: string;
      insuranceInputs?: InsuranceInputs;
      checklistState?: ChecklistItem[];
    }
  ) => {
    const res = await api.properties.update(propertyId, payload);
    setSavedProperties((prev) =>
      prev.map((item) => (item.id === propertyId ? res.property : item))
    );
  };

  const handleDeleteProperty = async (property: SavedProperty) => {
    await api.properties.remove(property.id);
    setSavedProperties((prev) => prev.filter((item) => item.id !== property.id));
    setCompareIds((prev) => prev.filter((id) => id !== property.id));
    if (selectedPropertyId === property.id) {
      setSelectedPropertyId(null);
    }
    showToast(`Removed "${property.nickname}".`);
  };

  const handleToggleCompare = (propertyId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(propertyId)) {
        return prev.filter((id) => id !== propertyId);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, propertyId];
    });
  };

  const handleOpenCompare = async () => {
    if (compareIds.length < 2) return;
    setCompareOpen(true);
    setCompareLoading(true);
    setCompareError(null);
    try {
      const res = await api.properties.compare(compareIds);
      setComparisons(res.comparisons);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Unable to compare homes.');
    } finally {
      setCompareLoading(false);
    }
  };

  const selectedProperty =
    savedProperties.find((item) => item.id === selectedPropertyId) ?? null;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      <header className="z-[900] flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((prev) => !prev)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            aria-label="Toggle My Homes sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <FloodWiseLogo />
          <div className="hidden sm:block">
            <h1 className="text-base font-bold leading-none text-brand-950">FloodWise</h1>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
              Flood Risk & Insurance Planner
            </p>
          </div>
        </div>

        <div ref={searchContainerRef} className="relative max-w-lg flex-1">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => {
                if (searchResults.length > 0) setShowDropdown(true);
              }}
              placeholder="Search US address or enter lat, lng (e.g. 29.2794, -94.8260)"
              aria-label="Search address or coordinates"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 outline-none transition focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-200 sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setShowDropdown(false);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {showDropdown && (searchResults.length > 0 || searching) && (
            <div className="absolute left-0 right-0 top-full z-[1100] mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
              {searching ? (
                <div className="px-4 py-3 text-xs text-slate-500">Searching addresses...</div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {searchResults.map((item, idx) => (
                    <li key={`${item.latitude}-${item.longitude}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectGeocode(item)}
                        className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-xs transition hover:bg-brand-50"
                      >
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-800">{item.displayName}</p>
                          <p className="text-[10px] text-slate-400 tabular-nums">
                            {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                            {item.isFallback ? ' (Fallback directory)' : ''}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 lg:flex">
                <UserIcon className="h-3.5 w-3.5 text-brand-600" />
                <span className="max-w-[160px] truncate text-xs font-semibold text-slate-800">
                  {user.fullName}
                </span>
                {user.isDemo && (
                  <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-800">
                    DEMO
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  setSelectedPropertyId(null);
                  showToast('Signed out.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleQuickDemo}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Try Demo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setAuthModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            </>
          )}
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className={`${
            mobileSidebarOpen
              ? 'fixed inset-y-16 left-0 z-[800] w-80 shadow-2xl'
              : 'hidden md:flex'
          } h-full`}
        >
          <Sidebar
            user={user}
            properties={savedProperties}
            loadingProperties={loadingProperties}
            selectedPropertyId={selectedPropertyId}
            compareIds={compareIds}
            onSelectProperty={handleSelectProperty}
            onDeleteProperty={handleDeleteProperty}
            onToggleCompare={handleToggleCompare}
            onOpenCompare={handleOpenCompare}
            onOpenAuth={(mode) => {
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
            onQuickDemo={handleQuickDemo}
          />
        </div>

        <div className="relative flex-1">
          <MapView
            basemap={basemap}
            layers={layers}
            savedProperties={savedProperties}
            selectedPropertyId={selectedPropertyId}
            activePoint={activePoint}
            flyToTarget={flyToTarget}
            onMapClick={handleMapClick}
            onSelectProperty={handleSelectProperty}
          />

          <LayerControl
            basemap={basemap}
            onBasemapChange={setBasemap}
            layers={layers}
            onToggleLayer={handleToggleLayer}
          />

          {!assessment && !loadingRisk && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-[600] -translate-x-1/2">
              <div className="rounded-full border border-slate-200/90 bg-white/95 px-4 py-2 text-xs font-medium text-slate-700 shadow-md backdrop-blur">
                Click anywhere on the map or search an address for an instant Home Risk Report
              </div>
            </div>
          )}
        </div>

        {(assessment || loadingRisk || riskError) && (
          <RiskReport
            assessment={assessment}
            loading={loadingRisk}
            error={riskError}
            user={user}
            savedProperty={selectedProperty}
            onClose={() => {
              setAssessment(null);
              setRiskError(null);
              setSelectedPropertyId(null);
              setActivePoint(null);
            }}
            onSaveProperty={handleSaveProperty}
            onUpdateProperty={handleUpdateProperty}
            onOpenAuth={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onQuickDemo={handleQuickDemo}
          />
        )}
      </main>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-1.5 text-[11px] text-slate-500">
        <span>
          FloodWise is an independent public web application powered by open federal data (FEMA
          NFHL, USGS 3DEP, OpenFEMA, NWS). For educational purposes only; not an official FEMA
          system.
        </span>
        <span className="font-medium text-slate-400">Educational estimates only</span>
      </footer>

      {toast && (
        <div
          role="status"
          className="fixed bottom-12 right-5 z-[1300] rounded-xl bg-brand-950 px-4 py-2.5 text-xs font-semibold text-white shadow-xl"
        >
          {toast}
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
      />

      <CompareModal
        isOpen={compareOpen}
        loading={compareLoading}
        error={compareError}
        comparisons={comparisons}
        onClose={() => setCompareOpen(false)}
      />
    </div>
  );
}
