import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { BasemapId, LayerVisibility, SavedProperty } from '../types';
import { getRiskBadgeStyles } from '../utils/format';

interface MapViewProps {
  basemap: BasemapId;
  layers: LayerVisibility;
  savedProperties: SavedProperty[];
  selectedPropertyId: number | null;
  activePoint: { lat: number; lng: number; label?: string } | null;
  flyToTarget: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  onMapClick: (lat: number, lng: number) => void;
  onSelectProperty: (property: SavedProperty) => void;
}

const FEMA_NFHL_EXPORT_BASE =
  'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/export';

const BASEMAP_TILES: Record<BasemapId, { url: string; attribution: string; maxZoom: number }> = {
  street: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 19,
  },
  light: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 16,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 18,
  },
};

// Convert slippy tile x, y, z into Web Mercator EPSG:3857 bounding box for FEMA ArcGIS MapServer export.
function tileToMercatorBbox(x: number, y: number, z: number): string {
  const originShift = 20037508.342789244;
  const tileSize = (2 * originShift) / Math.pow(2, z);
  const minX = -originShift + x * tileSize;
  const maxX = -originShift + (x + 1) * tileSize;
  const maxY = originShift - y * tileSize;
  const minY = originShift - (y + 1) * tileSize;
  return `${minX},${minY},${maxX},${maxY}`;
}

function createFemaExportLayer(layerIds: number[], opacity: number): L.TileLayer {
  const FemaTileLayer = L.TileLayer.extend({
    getTileUrl(coords: L.Coords) {
      const bbox = tileToMercatorBbox(coords.x, coords.y, coords.z);
      const params = new URLSearchParams({
        f: 'image',
        transparent: 'true',
        format: 'png32',
        layers: `show:${layerIds.join(',')}`,
        bbox,
        bboxSR: '3857',
        imageSR: '3857',
        size: '256,256',
      });
      return `${FEMA_NFHL_EXPORT_BASE}?${params.toString()}`;
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new (FemaTileLayer as any)('', {
    opacity,
    maxZoom: 19,
    minZoom: 8,
    attribution: 'FEMA NFHL',
  }) as L.TileLayer;
}

function createPinIcon(color: string, isSelected: boolean, zoneText: string): L.DivIcon {
  const size = isSelected ? 34 : 28;
  const ring = isSelected ? 'box-shadow: 0 0 0 4px rgba(29, 134, 171, 0.35);' : '';
  return L.divIcon({
    className: 'floodwise-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 9999px;
        background: ${color};
        border: 2.5px solid #ffffff;
        color: #ffffff;
        font-size: 10px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 10px rgba(15, 23, 42, 0.35);
        ${ring}
      ">${zoneText.slice(0, 4)}</div>
    `,
  });
}

function createActivePinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'floodwise-marker',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `
      <div style="
        width: 24px;
        height: 24px;
        border-radius: 9999px;
        background: #0ea5e9;
        border: 3px solid #ffffff;
        box-shadow: 0 0 0 5px rgba(14, 165, 233, 0.32), 0 4px 10px rgba(15, 23, 42, 0.3);
      "></div>
    `,
  });
}

export function MapView({
  basemap,
  layers,
  savedProperties,
  selectedPropertyId,
  activePoint,
  flyToTarget,
  onMapClick,
  onSelectProperty,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const basemapLayerRef = useRef<L.TileLayer | null>(null);
  const femaHazLayerRef = useRef<L.TileLayer | null>(null);
  const femaBfeLayerRef = useRef<L.TileLayer | null>(null);
  const femaPanelLayerRef = useRef<L.TileLayer | null>(null);
  const savedMarkersGroupRef = useRef<L.LayerGroup | null>(null);
  const activeMarkerRef = useRef<L.Marker | null>(null);

  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const onSelectPropertyRef = useRef(onSelectProperty);
  onSelectPropertyRef.current = onSelectProperty;

  // Initialize Leaflet map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [29.65, -93.6],
      zoom: 6,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    savedMarkersGroupRef.current = L.layerGroup().addTo(map);

    map.on('click', (event: L.LeafletMouseEvent) => {
      onMapClickRef.current(event.latlng.lat, event.latlng.lng);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      basemapLayerRef.current = null;
      femaHazLayerRef.current = null;
      femaBfeLayerRef.current = null;
      femaPanelLayerRef.current = null;
      savedMarkersGroupRef.current = null;
      activeMarkerRef.current = null;
    };
  }, []);

  // Update basemap layer.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (basemapLayerRef.current) {
      map.removeLayer(basemapLayerRef.current);
    }

    const spec = BASEMAP_TILES[basemap];
    const layer = L.tileLayer(spec.url, {
      attribution: spec.attribution,
      maxZoom: spec.maxZoom,
    });
    layer.addTo(map);
    layer.bringToBack();
    basemapLayerRef.current = layer;
  }, [basemap]);

  // Toggle FEMA NFHL overlays cleanly.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (layers.floodHazardZones) {
      if (!femaHazLayerRef.current) {
        femaHazLayerRef.current = createFemaExportLayer([28], 0.52);
      }
      if (!map.hasLayer(femaHazLayerRef.current)) {
        femaHazLayerRef.current.addTo(map);
      }
    } else if (femaHazLayerRef.current && map.hasLayer(femaHazLayerRef.current)) {
      map.removeLayer(femaHazLayerRef.current);
    }

    if (layers.baseFloodElevations) {
      if (!femaBfeLayerRef.current) {
        femaBfeLayerRef.current = createFemaExportLayer([16], 0.85);
      }
      if (!map.hasLayer(femaBfeLayerRef.current)) {
        femaBfeLayerRef.current.addTo(map);
      }
    } else if (femaBfeLayerRef.current && map.hasLayer(femaBfeLayerRef.current)) {
      map.removeLayer(femaBfeLayerRef.current);
    }

    if (layers.firmPanels) {
      if (!femaPanelLayerRef.current) {
        femaPanelLayerRef.current = createFemaExportLayer([3], 0.7);
      }
      if (!map.hasLayer(femaPanelLayerRef.current)) {
        femaPanelLayerRef.current.addTo(map);
      }
    } else if (femaPanelLayerRef.current && map.hasLayer(femaPanelLayerRef.current)) {
      map.removeLayer(femaPanelLayerRef.current);
    }
  }, [layers.floodHazardZones, layers.baseFloodElevations, layers.firmPanels]);

  // Render saved property markers.
  useEffect(() => {
    const group = savedMarkersGroupRef.current;
    if (!group) return;

    group.clearLayers();
    if (!layers.savedHomes) return;

    for (const prop of savedProperties) {
      const style = getRiskBadgeStyles(prop.riskLevel);
      const isSelected = prop.id === selectedPropertyId;
      const marker = L.marker([prop.latitude, prop.longitude], {
        icon: createPinIcon(style.pinColor, isSelected, prop.floodZone),
      });

      marker.bindTooltip(
        `<div style="font-weight:600;">${prop.nickname}</div><div style="font-size:11px;color:#475569;">Zone ${prop.floodZone} - ${style.shortLabel}</div>`,
        { direction: 'top', offset: [0, -12] }
      );

      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        onSelectPropertyRef.current(prop);
      });

      marker.addTo(group);
    }
  }, [savedProperties, selectedPropertyId, layers.savedHomes]);

  // Render active lookup pin (when inspecting an unsaved point).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (activeMarkerRef.current) {
      map.removeLayer(activeMarkerRef.current);
      activeMarkerRef.current = null;
    }

    if (activePoint && selectedPropertyId === null) {
      const marker = L.marker([activePoint.lat, activePoint.lng], {
        icon: createActivePinIcon(),
      });
      if (activePoint.label) {
        marker.bindTooltip(activePoint.label, { direction: 'top', offset: [0, -10] });
      }
      marker.addTo(map);
      activeMarkerRef.current = marker;
    }
  }, [activePoint, selectedPropertyId]);

  // Smooth flyTo on property select or address search.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    map.flyTo([flyToTarget.lat, flyToTarget.lng], flyToTarget.zoom ?? 14, {
      duration: 0.9,
    });
  }, [flyToTarget]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" aria-label="Interactive flood risk map" />
    </div>
  );
}
