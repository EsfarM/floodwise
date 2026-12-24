import { useState } from 'react';
import { ChevronDown, ChevronUp, Layers, Map as MapIcon } from 'lucide-react';
import type { BasemapId, LayerVisibility } from '../types';

interface LayerControlProps {
  basemap: BasemapId;
  onBasemapChange: (basemap: BasemapId) => void;
  layers: LayerVisibility;
  onToggleLayer: (key: keyof LayerVisibility) => void;
}

const BASEMAP_OPTIONS: Array<{ id: BasemapId; label: string }> = [
  { id: 'street', label: 'Street' },
  { id: 'light', label: 'Light' },
  { id: 'satellite', label: 'Satellite' },
];

export function LayerControl({
  basemap,
  onBasemapChange,
  layers,
  onToggleLayer,
}: LayerControlProps) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="pointer-events-auto absolute bottom-5 left-4 z-[600] w-64 rounded-xl border border-slate-200/90 bg-white/95 shadow-lg backdrop-blur">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800"
      >
        <span className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-brand-600" />
          Map Layers & Basemap
        </span>
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-slate-100 px-3.5 py-3">
          <div className="mb-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <MapIcon className="h-3.5 w-3.5" />
              Basemap
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {BASEMAP_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onBasemapChange(option.id)}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                    basemap === option.id
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              FEMA & Property Overlays
            </p>
            <label className="flex cursor-pointer items-center justify-between text-xs text-slate-700">
              <span>Flood Hazard Zones</span>
              <input
                type="checkbox"
                checked={layers.floodHazardZones}
                onChange={() => onToggleLayer('floodHazardZones')}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-xs text-slate-700">
              <span>Base Flood Elevations (BFE)</span>
              <input
                type="checkbox"
                checked={layers.baseFloodElevations}
                onChange={() => onToggleLayer('baseFloodElevations')}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-xs text-slate-700">
              <span>FIRM Map Panels</span>
              <input
                type="checkbox"
                checked={layers.firmPanels}
                onChange={() => onToggleLayer('firmPanels')}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-xs text-slate-700">
              <span>Saved Homes Pins</span>
              <input
                type="checkbox"
                checked={layers.savedHomes}
                onChange={() => onToggleLayer('savedHomes')}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
          </div>

          <div className="mt-3 border-t border-slate-100 pt-2.5">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Flood Risk Legend
            </p>
            <div className="grid grid-cols-3 gap-1.5 text-[11px] text-slate-600">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                High (VE/AE)
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Mod (X500)
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                Low (X)
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
