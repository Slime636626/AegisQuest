/**
 * AegisQuest Guard — Interactive Google Maps Geofence Editor
 *
 * Uses Google Maps JavaScript API (`maps` + `places` libraries) with Nordic Carbon & Gold styling.
 * Falls back gracefully to an exact coordinate & radius editor when `VITE_GOOGLE_MAPS_API_KEY`
 * is missing or Google Cloud Billing is not yet activated (`gm_authFailure`).
 *
 * Terms of Service: https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_git_agentskills_v1
 */

export type GeofenceZoneType = 'home' | 'school' | 'restricted';

export interface GeofenceZone {
  id: string;
  name: string;
  type: GeofenceZoneType;
  lat: number;
  lng: number;
  radiusMeters: number;
  active?: boolean;
  childId?: string;
}

export interface ChildLocation {
  childId: string;
  name: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  updatedAt?: string;
  isMock?: boolean;
}

export interface GeofenceCircleConfig {
  center: { lat: number; lng: number };
  radius: number;
  strokeColor: string;
  strokeOpacity: number;
  strokeWeight: number;
  fillColor: string;
  fillOpacity: number;
}

export interface GeofenceMapLabels {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  zoneNamePlaceholder: string;
  typeHome: string;
  typeSchool: string;
  typeRestricted: string;
  radiusLabel: string;
  latLabel: string;
  lngLabel: string;
  addZone: string;
  saveZone: string;
  deleteZone: string;
  emptyZones: string;
  hintClickMap: string;
  hintDragMarker: string;
  fallbackMissingKey: string;
  fallbackAuthFailed: string;
  fallbackScriptError: string;
  insideLabel: string;
  outsideLabel: string;
  mockWarning: string;
  gpsButtonLabel: string;
  gpsLocating: string;
  gpsFound: string;
  gpsDenied: string;
  gpsUnavailable: string;
}

export interface GoogleGeofenceMapOptions {
  apiKey?: string;
  mapId?: string;
  language?: string;
  region?: string;
  theme?: 'light' | 'dark';
  zones?: GeofenceZone[];
  childLocations?: ChildLocation[];
  defaultCenter?: { lat: number; lng: number };
  defaultZoom?: number;
  defaultRadiusMeters?: number;
  labels?: Partial<GeofenceMapLabels>;
  onAddZone?: (zone: GeofenceZone) => void;
  onUpdateZone?: (zone: GeofenceZone) => void;
  onDeleteZone?: (zoneId: string) => void;
  onChange?: (zones: GeofenceZone[]) => void;
  onAuthFailure?: () => void;
}

export interface GoogleGeofenceMapHandle {
  getZones(): GeofenceZone[];
  setZones(zones: GeofenceZone[]): void;
  setChildLocations(locations: ChildLocation[]): void;
  destroy(): void;
}

export const ZONE_COLORS: Record<GeofenceZoneType, string> = {
  home: '#15803D',
  school: '#CA8A04',
  restricted: '#DC2626',
};

export const MIN_RADIUS_METERS = 50;
export const MAX_RADIUS_METERS = 2000;
export const DEFAULT_RADIUS_METERS = 200;
export const DEFAULT_MAP_CENTER = { lat: 48.1486, lng: 17.1077 };
export const GMP_ATTRIBUTION_ID = 'gmp_git_agentskills_v1';

const DEFAULT_LABELS: GeofenceMapLabels = {
  title: 'Geofence zóny',
  subtitle: 'Kliknite do mapy alebo zadajte súradnice pre vytvorenie bezpečnej alebo obmedzenej zóny.',
  searchPlaceholder: 'Hľadať adresu alebo miesto…',
  zoneNamePlaceholder: 'Názov zóny (napr. Domov, Škola)',
  typeHome: 'Domov',
  typeSchool: 'Škola',
  typeRestricted: 'Obmedzená',
  radiusLabel: 'Polomer',
  latLabel: 'Zem. šírka (lat)',
  lngLabel: 'Zem. dĺžka (lng)',
  addZone: 'Pridať zónu',
  saveZone: 'Uložiť zmenu',
  deleteZone: 'Odstrániť',
  emptyZones: 'Zatiaľ nie sú nastavené žiadne zóny.',
  hintClickMap: 'Kliknutím do mapy umiestnite novú zónu.',
  hintDragMarker: 'Potiahnutím značky upravíte polohu zóny.',
  fallbackMissingKey:
    'Google Maps API kľúč (VITE_GOOGLE_MAPS_API_KEY) nie je nastavený. Môžete spravovať zóny manuálne cez súradnice a polomer nižšie.',
  fallbackAuthFailed:
    'Google Cloud Billing pre Google Maps zatiaľ nie je aktivovaný (gm_authFailure). Zóny môžete naďalej plnohodnotne upravovať cez presné súradnice a polomer nižšie.',
  fallbackScriptError:
    'Nepodarilo sa načítať Google Maps JavaScript API. Používa sa záložný režim s manuálnym zadávaním súradníc a polomeru.',
  insideLabel: 'V zóne',
  outsideLabel: 'Mimo zóny',
  mockWarning: 'Zistená simulovaná poloha',
  gpsButtonLabel: '📍 Moja aktuálna poloha (GPS)',
  gpsLocating: 'Hľadám GPS…',
  gpsFound: 'Poloha nájdená',
  gpsDenied: 'Prístup k GPS bol zamietnutý. Povoľte polohu v prehliadači.',
  gpsUnavailable: 'GPS poloha nie je dostupná na tomto zariadení.',
};

const NORDIC_CARBON_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1a1a18' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#141413' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#a1a1aa' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#facc15' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#a1a1aa' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1e261f' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2a2a27' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#32322e' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a372a' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#ca8a04' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#252522' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#121518' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#71717a' }] },
];

export function clampRadius(radiusMeters: number): number {
  if (!Number.isFinite(radiusMeters)) return DEFAULT_RADIUS_METERS;
  return Math.round(Math.min(MAX_RADIUS_METERS, Math.max(MIN_RADIUS_METERS, radiusMeters)));
}

export function getZoneColor(type: GeofenceZoneType): string {
  return ZONE_COLORS[type] ?? ZONE_COLORS.home;
}

export function getZoneCircleConfig(zone: Pick<GeofenceZone, 'type' | 'lat' | 'lng' | 'radiusMeters'>): GeofenceCircleConfig {
  const color = getZoneColor(zone.type);
  return {
    center: { lat: zone.lat, lng: zone.lng },
    radius: clampRadius(zone.radiusMeters),
    strokeColor: color,
    strokeOpacity: 0.92,
    strokeWeight: 2,
    fillColor: color,
    fillOpacity: zone.type === 'restricted' ? 0.24 : 0.18,
  };
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const earthRadiusMeters = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

export function isPointInZone(
  lat: number,
  lng: number,
  zone: Pick<GeofenceZone, 'lat' | 'lng' | 'radiusMeters'>,
  hysteresisMeters = 0,
): boolean {
  const distance = haversineMeters(lat, lng, zone.lat, zone.lng);
  return distance <= clampRadius(zone.radiusMeters) + Math.max(0, hysteresisMeters);
}

export function buildMapsScriptUrl(apiKey: string, language = 'sk', region = 'SK'): string {
  const params = new URLSearchParams({
    key: apiKey.trim(),
    libraries: 'places',
    v: 'weekly',
    language,
    region,
  });
  return `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
}

export function shouldUseFallback(apiKey: string | undefined | null, authFailed: boolean): boolean {
  return authFailed || !apiKey || apiKey.trim().length === 0;
}

export function resolveConfiguredMapsApiKey(explicitKey?: string): string {
  if (typeof explicitKey === 'string') return explicitKey.trim();
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const fromVite = metaEnv?.VITE_GOOGLE_MAPS_API_KEY;
  if (typeof fromVite === 'string') return fromVite.trim();
  return '';
}

export function createGeofenceStore(initialZones: GeofenceZone[] = []) {
  let zones: GeofenceZone[] = initialZones.map((z) => ({
    ...z,
    radiusMeters: clampRadius(z.radiusMeters),
  }));
  let selectedId: string | null = zones[0]?.id ?? null;
  const listeners = new Set<(next: GeofenceZone[]) => void>();

  const emit = () => {
    const snapshot = zones.map((z) => ({ ...z }));
    listeners.forEach((fn) => fn(snapshot));
  };

  return {
    getZones(): GeofenceZone[] {
      return zones.map((z) => ({ ...z }));
    },
    setZones(nextZones: GeofenceZone[]): void {
      zones = nextZones.map((z) => ({
        ...z,
        radiusMeters: clampRadius(z.radiusMeters),
      }));
      if (selectedId && !zones.some((z) => z.id === selectedId)) {
        selectedId = zones[0]?.id ?? null;
      }
      emit();
    },
    addZone(input: Omit<GeofenceZone, 'id'> & { id?: string }): GeofenceZone {
      const zone: GeofenceZone = {
        ...input,
        id: input.id ?? `zone_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: input.name.trim() || input.type.toUpperCase(),
        lat: Number(input.lat.toFixed(6)),
        lng: Number(input.lng.toFixed(6)),
        radiusMeters: clampRadius(input.radiusMeters),
        active: input.active ?? true,
      };
      zones = [...zones, zone];
      selectedId = zone.id;
      emit();
      return { ...zone };
    },
    updateZone(id: string, patch: Partial<Omit<GeofenceZone, 'id'>>): GeofenceZone | null {
      const index = zones.findIndex((z) => z.id === id);
      if (index === -1) return null;
      const current = zones[index];
      const updated: GeofenceZone = {
        ...current,
        ...patch,
        id: current.id,
        name: patch.name !== undefined ? patch.name.trim() || current.name : current.name,
        lat: patch.lat !== undefined ? Number(patch.lat.toFixed(6)) : current.lat,
        lng: patch.lng !== undefined ? Number(patch.lng.toFixed(6)) : current.lng,
        radiusMeters:
          patch.radiusMeters !== undefined ? clampRadius(patch.radiusMeters) : current.radiusMeters,
      };
      zones = zones.map((z, i) => (i === index ? updated : z));
      emit();
      return { ...updated };
    },
    deleteZone(id: string): boolean {
      const next = zones.filter((z) => z.id !== id);
      if (next.length === zones.length) return false;
      zones = next;
      if (selectedId === id) selectedId = zones[0]?.id ?? null;
      emit();
      return true;
    },
    getSelectedId(): string | null {
      return selectedId;
    },
    selectZone(id: string | null): void {
      selectedId = id;
    },
    subscribe(listener: (next: GeofenceZone[]) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// Minimal runtime typings for Google Maps JS API (avoids needing @types/google.maps).
type GMapLatLng = { lat(): number; lng(): number };
type GMapInstance = {
  addListener(event: string, handler: (ev: { latLng?: GMapLatLng }) => void): { remove(): void };
  panTo(pos: { lat: number; lng: number }): void;
  setZoom(zoom: number): void;
  fitBounds(bounds: unknown, padding?: number): void;
};
type GMapCircle = {
  setMap(map: GMapInstance | null): void;
  setCenter(center: { lat: number; lng: number }): void;
  setRadius(radius: number): void;
  setOptions(opts: Partial<GeofenceCircleConfig>): void;
};
type GMapMarkerLike = {
  setMap?: (map: GMapInstance | null) => void;
  map?: GMapInstance | null;
  position?: { lat: number; lng: number };
  setPosition?: (pos: { lat: number; lng: number }) => void;
  addListener?: (event: string, handler: (ev: { latLng?: GMapLatLng }) => void) => { remove(): void };
};
type GoogleMapsNamespace = {
  maps?: {
    Map?: new (el: HTMLElement, opts: Record<string, unknown>) => GMapInstance;
    Circle?: new (opts: GeofenceCircleConfig & { map: GMapInstance }) => GMapCircle;
    Marker?: new (opts: Record<string, unknown>) => GMapMarkerLike;
    SymbolPath?: { CIRCLE: unknown };
    importLibrary?: (name: string) => Promise<Record<string, unknown>>;
    places?: {
      AutocompleteSessionToken?: new () => unknown;
      AutocompleteSuggestion?: {
        fetchAutocompleteSuggestions: (req: {
          input: string;
          sessionToken?: unknown;
        }) => Promise<{
          suggestions?: Array<{
            placePrediction?: {
              text?: { text?: string };
              toPlace?: () => {
                fetchFields: (opts: { fields: string[] }) => Promise<void>;
                location?: { lat(): number; lng(): number };
                displayName?: string;
                formattedAddress?: string;
              };
            };
          }>;
        }>;
      };
    };
  };
};

let mapsScriptPromise: Promise<void> | null = null;
let loadedScriptKey = '';

function getGoogleNamespace(): GoogleMapsNamespace | undefined {
  return (globalThis as unknown as { google?: GoogleMapsNamespace }).google;
}

function loadGoogleMapsScript(apiKey: string, language: string, region: string): Promise<void> {
  const existing = getGoogleNamespace();
  if (existing?.maps?.Map) {
    return Promise.resolve();
  }
  if (mapsScriptPromise && loadedScriptKey === apiKey) {
    return mapsScriptPromise;
  }
  loadedScriptKey = apiKey;
  mapsScriptPromise = new Promise<void>((resolve, reject) => {
    const scriptId = 'aegisquest-google-maps-js';
    const existingEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (existingEl) {
      existingEl.addEventListener('load', () => resolve(), { once: true });
      existingEl.addEventListener('error', () => reject(new Error('MAPS_SCRIPT_LOAD_ERROR')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = scriptId;
    script.src = buildMapsScriptUrl(apiKey, language, region);
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      mapsScriptPromise = null;
      reject(new Error('MAPS_SCRIPT_LOAD_ERROR'));
    };
    document.head.appendChild(script);
  });
  return mapsScriptPromise;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ensureStylesInjected(): void {
  const id = 'aq-geofence-map-styles';
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = `
    .aq-gf-root {
      display: grid;
      grid-template-columns: minmax(0, 1.45fr) minmax(290px, 1fr);
      gap: 16px;
      background: #141413;
      color: #F9F9F8;
      border: 1px solid #32322E;
      border-radius: 16px;
      padding: 16px;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif;
    }
    @media (max-width: 900px) {
      .aq-gf-root { grid-template-columns: 1fr; }
    }
    .aq-gf-map-col {
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-width: 0;
    }
    .aq-gf-search-wrap {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .aq-gf-input {
      width: 100%;
      box-sizing: border-box;
      background: #20201E;
      color: #F9F9F8;
      border: 1px solid #32322E;
      border-radius: 10px;
      padding: 9px 12px;
      font-size: 13px;
      outline: none;
    }
    .aq-gf-input:focus-visible {
      border-color: #EAB308;
      box-shadow: 0 0 0 2px rgba(234, 179, 8, 0.28);
    }
    .aq-gf-suggestions {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      z-index: 20;
      background: #20201E;
      border: 1px solid #32322E;
      border-radius: 10px;
      margin-top: 4px;
      overflow: hidden;
      box-shadow: 0 12px 24px rgba(0, 0, 0, 0.45);
    }
    .aq-gf-suggestion-btn {
      width: 100%;
      text-align: left;
      background: transparent;
      color: #F9F9F8;
      border: 0;
      border-bottom: 1px solid #2A2A27;
      padding: 9px 12px;
      font-size: 13px;
      cursor: pointer;
    }
    .aq-gf-suggestion-btn:last-child { border-bottom: 0; }
    .aq-gf-suggestion-btn:hover,
    .aq-gf-suggestion-btn:focus-visible {
      background: #2A2A27;
      color: #FACC15;
    }
    .aq-gf-banner {
      display: none;
      background: rgba(202, 138, 4, 0.14);
      border: 1px solid rgba(234, 179, 8, 0.5);
      color: #FDE68A;
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .aq-gf-banner.is-visible { display: block; }
    .aq-gf-canvas {
      width: 100%;
      min-height: 380px;
      height: 410px;
      border-radius: 12px;
      border: 1px solid #32322E;
      background: radial-gradient(circle at 30% 25%, #242420 0%, #141413 72%);
      overflow: hidden;
      position: relative;
    }
    .aq-gf-fallback-surface {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px;
      text-align: center;
      gap: 10px;
      color: #A1A1AA;
      background-image:
        linear-gradient(to right, rgba(234, 179, 8, 0.06) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(234, 179, 8, 0.06) 1px, transparent 1px);
      background-size: 32px 32px;
    }
    .aq-gf-fallback-badge {
      background: rgba(234, 179, 8, 0.16);
      color: #FACC15;
      border: 1px solid rgba(234, 179, 8, 0.4);
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 600;
    }
    .aq-gf-hint {
      font-size: 12px;
      color: #A1A1AA;
      margin: 0;
    }
    .aq-gf-panel {
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: #20201E;
      border: 1px solid #32322E;
      border-radius: 12px;
      padding: 14px;
      min-width: 0;
    }
    .aq-gf-heading {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
      color: #F9F9F8;
    }
    .aq-gf-sub {
      margin: 2px 0 0;
      font-size: 12px;
      color: #A1A1AA;
    }
    .aq-gf-types {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .aq-gf-type-btn {
      background: #141413;
      color: #A1A1AA;
      border: 1px solid #32322E;
      border-radius: 9px;
      padding: 7px 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
    }
    .aq-gf-type-btn.is-active {
      color: #F9F9F8;
      border-color: #EAB308;
      background: #2A2A27;
    }
    .aq-gf-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .aq-gf-coords {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .aq-gf-label {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11.5px;
      color: #A1A1AA;
    }
    .aq-gf-slider-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: #A1A1AA;
    }
    .aq-gf-slider-val {
      color: #FACC15;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .aq-gf-slider {
      width: 100%;
      accent-color: #EAB308;
      cursor: pointer;
    }
    .aq-gf-primary-btn {
      background: #EAB308;
      color: #141413;
      border: 0;
      border-radius: 10px;
      padding: 9px 14px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .aq-gf-primary-btn:hover { background: #FACC15; }
    .aq-gf-toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .aq-gf-gps-btn {
      background: #292926;
      color: #FACC15;
      border: 1px solid rgba(234, 179, 8, 0.55);
      border-radius: 10px;
      padding: 8px 12px;
      min-height: 40px;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .aq-gf-gps-btn:hover:not(:disabled) { background: #34342F; border-color: #FACC15; }
    .aq-gf-gps-btn:focus-visible { outline: 2px solid #FACC15; outline-offset: 2px; }
    .aq-gf-gps-btn:disabled { opacity: 0.65; cursor: wait; }
    .aq-gf-gps-status {
      font-size: 12px;
      color: #A8A8A0;
    }
    .aq-gf-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 220px;
      overflow-y: auto;
    }
    .aq-gf-zone-card {
      background: #141413;
      border: 1px solid #32322E;
      border-radius: 10px;
      padding: 9px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .aq-gf-zone-card.is-selected { border-color: #EAB308; }
    .aq-gf-zone-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .aq-gf-zone-name {
      font-size: 13px;
      font-weight: 600;
      color: #F9F9F8;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .aq-gf-zone-detail {
      font-size: 11px;
      color: #A1A1AA;
      font-variant-numeric: tabular-nums;
    }
    .aq-gf-del-btn {
      background: rgba(220, 38, 38, 0.14);
      color: #FCA5A5;
      border: 1px solid rgba(220, 38, 38, 0.35);
      border-radius: 8px;
      padding: 5px 8px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .aq-gf-del-btn:hover { background: rgba(220, 38, 38, 0.28); }
    .aq-gf-children {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .aq-gf-child-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #141413;
      border: 1px solid #32322E;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11.5px;
      color: #F9F9F8;
      font-variant-numeric: tabular-nums;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Mounts an interactive Google Maps Geofence Editor inside `container`.
 * Always keeps manual exact coordinate & radius controls available if the API key
 * is missing or Google Cloud Billing is not yet activated (`gm_authFailure`).
 */
export function mountGoogleGeofenceMap(
  container: HTMLElement,
  options: GoogleGeofenceMapOptions = {},
): GoogleGeofenceMapHandle {
  ensureStylesInjected();

  const labels: GeofenceMapLabels = { ...DEFAULT_LABELS, ...(options.labels ?? {}) };
  const apiKey = resolveConfiguredMapsApiKey(options.apiKey);
  const store = createGeofenceStore(options.zones ?? []);
  let childLocations: ChildLocation[] = [...(options.childLocations ?? [])];

  let draftType: GeofenceZoneType = 'home';
  let draftRadius = clampRadius(options.defaultRadiusMeters ?? DEFAULT_RADIUS_METERS);
  let draftCenter = { ...(options.defaultCenter ?? DEFAULT_MAP_CENTER) };
  let authFailed = false;
  let destroyed = false;

  let mapInstance: GMapInstance | null = null;
  let mapClickListener: { remove(): void } | null = null;
  const zoneOverlays = new Map<
    string,
    {
      circle: GMapCircle;
      marker: GMapMarkerLike;
      dragListener?: { remove(): void };
      clickListener?: { remove(): void };
    }
  >();
  const childMarkers: GMapMarkerLike[] = [];
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let lastAutocompleteQuery = '';
  let sessionToken: unknown = null;

  const previousAuthFailure = (globalThis as unknown as { gm_authFailure?: () => void }).gm_authFailure;

  container.innerHTML = `
    <section class="aq-gf-root" aria-label="${escapeHtml(labels.title)}">
      <div class="aq-gf-map-col">
        <div class="aq-gf-toolbar">
          <div class="aq-gf-search-wrap" style="flex:1;min-width:200px">
            <input
              type="search"
              class="aq-gf-input"
              data-gf-search
              placeholder="${escapeHtml(labels.searchPlaceholder)}"
              aria-label="${escapeHtml(labels.searchPlaceholder)}"
              autocomplete="off"
            />
            <div class="aq-gf-suggestions" data-gf-suggestions hidden></div>
          </div>
          <button type="button" class="aq-gf-gps-btn" data-gf-gps>${escapeHtml(labels.gpsButtonLabel)}</button>
        </div>
        <div class="aq-gf-gps-status" data-gf-gps-status aria-live="polite"></div>
        <div class="aq-gf-banner" role="alert" data-gf-banner></div>
        <div class="aq-gf-canvas" data-gf-canvas></div>
        <p class="aq-gf-hint">${escapeHtml(labels.hintClickMap)} ${escapeHtml(labels.hintDragMarker)}</p>
        <div class="aq-gf-children" data-gf-children></div>
      </div>
      <aside class="aq-gf-panel">
        <div>
          <h3 class="aq-gf-heading">${escapeHtml(labels.title)}</h3>
          <p class="aq-gf-sub">${escapeHtml(labels.subtitle)}</p>
        </div>
        <input
          type="text"
          class="aq-gf-input"
          data-gf-name
          placeholder="${escapeHtml(labels.zoneNamePlaceholder)}"
          aria-label="${escapeHtml(labels.zoneNamePlaceholder)}"
        />
        <div class="aq-gf-types" role="group" aria-label="${escapeHtml(labels.title)}">
          <button type="button" class="aq-gf-type-btn is-active" data-gf-type="home">
            <span class="aq-gf-dot" style="background:${ZONE_COLORS.home}"></span>${escapeHtml(labels.typeHome)}
          </button>
          <button type="button" class="aq-gf-type-btn" data-gf-type="school">
            <span class="aq-gf-dot" style="background:${ZONE_COLORS.school}"></span>${escapeHtml(labels.typeSchool)}
          </button>
          <button type="button" class="aq-gf-type-btn" data-gf-type="restricted">
            <span class="aq-gf-dot" style="background:${ZONE_COLORS.restricted}"></span>${escapeHtml(labels.typeRestricted)}
          </button>
        </div>
        <div class="aq-gf-coords">
          <label class="aq-gf-label">
            <span>${escapeHtml(labels.latLabel)}</span>
            <input type="number" step="0.0001" class="aq-gf-input tabular" data-gf-lat value="${draftCenter.lat.toFixed(6)}" />
          </label>
          <label class="aq-gf-label">
            <span>${escapeHtml(labels.lngLabel)}</span>
            <input type="number" step="0.0001" class="aq-gf-input tabular" data-gf-lng value="${draftCenter.lng.toFixed(6)}" />
          </label>
        </div>
        <div>
          <div class="aq-gf-slider-row">
            <span>${escapeHtml(labels.radiusLabel)}</span>
            <span class="aq-gf-slider-val" data-gf-radius-val>${draftRadius} m</span>
          </div>
          <input
            type="range"
            min="${MIN_RADIUS_METERS}"
            max="${MAX_RADIUS_METERS}"
            step="10"
            value="${draftRadius}"
            class="aq-gf-slider"
            data-gf-radius
            aria-label="${escapeHtml(labels.radiusLabel)}"
          />
        </div>
        <button type="button" class="aq-gf-primary-btn" data-gf-add>${escapeHtml(labels.addZone)}</button>
        <div class="aq-gf-list" data-gf-list></div>
      </aside>
    </section>
  `;

  const searchInput = container.querySelector('[data-gf-search]') as HTMLInputElement;
  const suggestionsBox = container.querySelector('[data-gf-suggestions]') as HTMLDivElement;
  const bannerEl = container.querySelector('[data-gf-banner]') as HTMLDivElement;
  const canvasEl = container.querySelector('[data-gf-canvas]') as HTMLDivElement;
  const childrenEl = container.querySelector('[data-gf-children]') as HTMLDivElement;
  const nameInput = container.querySelector('[data-gf-name]') as HTMLInputElement;
  const latInput = container.querySelector('[data-gf-lat]') as HTMLInputElement;
  const lngInput = container.querySelector('[data-gf-lng]') as HTMLInputElement;
  const radiusInput = container.querySelector('[data-gf-radius]') as HTMLInputElement;
  const radiusValEl = container.querySelector('[data-gf-radius-val]') as HTMLSpanElement;
  const addBtn = container.querySelector('[data-gf-add]') as HTMLButtonElement;
  const gpsBtn = container.querySelector('[data-gf-gps]') as HTMLButtonElement | null;
  const gpsStatusEl = container.querySelector('[data-gf-gps-status]') as HTMLDivElement | null;
  const listEl = container.querySelector('[data-gf-list]') as HTMLDivElement;
  const typeBtns = Array.from(container.querySelectorAll('[data-gf-type]')) as HTMLButtonElement[];

  gpsBtn?.addEventListener('click', () => {
    const geo = (globalThis.navigator as Navigator | undefined)?.geolocation;
    if (!geo || typeof geo.getCurrentPosition !== 'function') {
      if (gpsStatusEl) gpsStatusEl.textContent = labels.gpsUnavailable;
      return;
    }
    if (gpsBtn) gpsBtn.disabled = true;
    if (gpsStatusEl) gpsStatusEl.textContent = labels.gpsLocating;
    geo.getCurrentPosition(
      (pos) => {
        if (destroyed) return;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null;
        draftCenter = { lat, lng };
        latInput.value = lat.toFixed(6);
        lngInput.value = lng.toFixed(6);
        if (mapInstance) {
          mapInstance.panTo({ lat, lng });
          mapInstance.setZoom(16);
        }
        if (gpsStatusEl) {
          gpsStatusEl.textContent = acc !== null ? `${labels.gpsFound} (±${acc}m)` : labels.gpsFound;
        }
        if (gpsBtn) gpsBtn.disabled = false;
      },
      (err) => {
        if (destroyed) return;
        if (gpsStatusEl) {
          gpsStatusEl.textContent = err?.code === 1 ? labels.gpsDenied : labels.gpsUnavailable;
        }
        if (gpsBtn) gpsBtn.disabled = false;
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });

  const showFallback = (reason: 'missing' | 'auth' | 'script') => {
    const text =
      reason === 'missing'
        ? labels.fallbackMissingKey
        : reason === 'auth'
          ? labels.fallbackAuthFailed
          : labels.fallbackScriptError;
    bannerEl.textContent = text;
    bannerEl.classList.add('is-visible');
    if (!mapInstance || reason === 'auth') {
      const zones = store.getZones();
      canvasEl.innerHTML = `
        <div class="aq-gf-fallback-surface">
          <span class="aq-gf-fallback-badge">${reason === 'auth' ? 'Billing Required' : 'Offline Coordinate Editor'}</span>
          <div style="font-size:13px;color:#F9F9F8;font-weight:600;">${zones.length} ${escapeHtml(labels.title)}</div>
          <div style="font-size:12px;max-width:340px;">${escapeHtml(text)}</div>
        </div>
      `;
    }
  };

  const notifyChange = () => {
    options.onChange?.(store.getZones());
  };

  const clearZoneOverlays = () => {
    zoneOverlays.forEach((ov) => {
      ov.circle.setMap(null);
      if (ov.marker.setMap) ov.marker.setMap(null);
      if ('map' in ov.marker) ov.marker.map = null;
      ov.dragListener?.remove();
      ov.clickListener?.remove();
    });
    zoneOverlays.clear();
  };

  const clearChildMarkers = () => {
    childMarkers.forEach((m) => {
      if (m.setMap) m.setMap(null);
      if ('map' in m) m.map = null;
    });
    childMarkers.length = 0;
  };

  const syncMapOverlays = () => {
    const g = getGoogleNamespace();
    if (!mapInstance || !g?.maps?.Circle || !g.maps.Marker) return;
    clearZoneOverlays();
    const zones = store.getZones();

    for (const zone of zones) {
      const circleConfig = getZoneCircleConfig(zone);
      const circle = new g.maps.Circle({ ...circleConfig, map: mapInstance });
      const marker = new g.maps.Marker({
        map: mapInstance,
        position: { lat: zone.lat, lng: zone.lng },
        title: `${zone.name} (${zone.radiusMeters} m)`,
        draggable: true,
        icon: g.maps.SymbolPath
          ? {
              path: g.maps.SymbolPath.CIRCLE,
              scale: 9,
              fillColor: getZoneColor(zone.type),
              fillOpacity: 1,
              strokeColor: '#F9F9F8',
              strokeWeight: 2,
            }
          : undefined,
      });

      const dragListener = marker.addListener?.('dragend', (ev) => {
        if (!ev.latLng) return;
        const updated = store.updateZone(zone.id, {
          lat: ev.latLng.lat(),
          lng: ev.latLng.lng(),
        });
        if (updated) {
          circle.setCenter({ lat: updated.lat, lng: updated.lng });
          latInput.value = updated.lat.toFixed(6);
          lngInput.value = updated.lng.toFixed(6);
          options.onUpdateZone?.(updated);
          notifyChange();
        }
      });

      const clickListener = marker.addListener?.('click', () => {
        store.selectZone(zone.id);
        draftType = zone.type;
        draftRadius = zone.radiusMeters;
        draftCenter = { lat: zone.lat, lng: zone.lng };
        latInput.value = zone.lat.toFixed(6);
        lngInput.value = zone.lng.toFixed(6);
        radiusInput.value = String(zone.radiusMeters);
        radiusValEl.textContent = `${zone.radiusMeters} m`;
        updateTypeButtons();
        renderZoneList();
      });

      zoneOverlays.set(zone.id, { circle, marker, dragListener, clickListener });
    }

    clearChildMarkers();
    for (const child of childLocations) {
      const marker = new g.maps.Marker({
        map: mapInstance,
        position: { lat: child.lat, lng: child.lng },
        title: child.isMock ? `${child.name} — ${labels.mockWarning}` : child.name,
        icon: g.maps.SymbolPath
          ? {
              path: g.maps.SymbolPath.CIRCLE,
              scale: 10,
              fillColor: child.isMock ? '#DC2626' : '#EAB308',
              fillOpacity: 1,
              strokeColor: '#141413',
              strokeWeight: 2.5,
            }
          : undefined,
      });
      childMarkers.push(marker);
    }
  };

  const renderChildBadges = () => {
    if (childLocations.length === 0) {
      childrenEl.innerHTML = '';
      return;
    }
    const zones = store.getZones();
    childrenEl.innerHTML = childLocations
      .map((child) => {
        const inside = zones.find((z) => isPointInZone(child.lat, child.lng, z));
        const statusText = child.isMock
          ? labels.mockWarning
          : inside
            ? `${labels.insideLabel}: ${inside.name}`
            : labels.outsideLabel;
        const dotColor = child.isMock ? '#DC2626' : inside ? '#22C55E' : '#EAB308';
        return `<span class="aq-gf-child-pill"><span class="aq-gf-dot" style="background:${dotColor}"></span>${escapeHtml(child.name)} · ${escapeHtml(statusText)} (${child.lat.toFixed(4)}, ${child.lng.toFixed(4)})</span>`;
      })
      .join('');
  };

  const renderZoneList = () => {
    const zones = store.getZones();
    const selectedId = store.getSelectedId();
    if (zones.length === 0) {
      listEl.innerHTML = `<p class="aq-gf-hint">${escapeHtml(labels.emptyZones)}</p>`;
      return;
    }
    listEl.innerHTML = zones
      .map(
        (zone) => `
        <div class="aq-gf-zone-card${zone.id === selectedId ? ' is-selected' : ''}" data-gf-card="${escapeHtml(zone.id)}">
          <div class="aq-gf-zone-meta">
            <div class="aq-gf-zone-name">
              <span class="aq-gf-dot" style="background:${getZoneColor(zone.type)}"></span>
              <span>${escapeHtml(zone.name)}</span>
            </div>
            <div class="aq-gf-zone-detail">${zone.lat.toFixed(5)}, ${zone.lng.toFixed(5)} · ${zone.radiusMeters} m</div>
          </div>
          <button type="button" class="aq-gf-del-btn" data-gf-delete="${escapeHtml(zone.id)}">${escapeHtml(labels.deleteZone)}</button>
        </div>
      `,
      )
      .join('');

    listEl.querySelectorAll('[data-gf-delete]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = (btn as HTMLElement).dataset.gfDelete;
        if (!id) return;
        if (store.deleteZone(id)) {
          options.onDeleteZone?.(id);
          notifyChange();
          renderZoneList();
          renderChildBadges();
          syncMapOverlays();
        }
      });
    });

    listEl.querySelectorAll('[data-gf-card]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = (card as HTMLElement).dataset.gfCard;
        const zone = store.getZones().find((z) => z.id === id);
        if (!zone) return;
        store.selectZone(zone.id);
        draftType = zone.type;
        draftRadius = zone.radiusMeters;
        draftCenter = { lat: zone.lat, lng: zone.lng };
        latInput.value = zone.lat.toFixed(6);
        lngInput.value = zone.lng.toFixed(6);
        radiusInput.value = String(zone.radiusMeters);
        radiusValEl.textContent = `${zone.radiusMeters} m`;
        updateTypeButtons();
        renderZoneList();
        mapInstance?.panTo({ lat: zone.lat, lng: zone.lng });
      });
    });
  };

  const updateTypeButtons = () => {
    typeBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.gfType === draftType);
    });
  };

  const typeDefaultName = (type: GeofenceZoneType): string => {
    if (type === 'school') return labels.typeSchool;
    if (type === 'restricted') return labels.typeRestricted;
    return labels.typeHome;
  };

  const commitNewZone = (lat: number, lng: number) => {
    const zone = store.addZone({
      name: nameInput.value.trim() || typeDefaultName(draftType),
      type: draftType,
      lat,
      lng,
      radiusMeters: draftRadius,
    });
    nameInput.value = '';
    latInput.value = zone.lat.toFixed(6);
    lngInput.value = zone.lng.toFixed(6);
    options.onAddZone?.(zone);
    notifyChange();
    renderZoneList();
    renderChildBadges();
    syncMapOverlays();
  };

  typeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextType = btn.dataset.gfType as GeofenceZoneType | undefined;
      if (!nextType || !(nextType in ZONE_COLORS)) return;
      draftType = nextType;
      updateTypeButtons();
    });
  });

  radiusInput.addEventListener('input', () => {
    draftRadius = clampRadius(Number(radiusInput.value));
    radiusValEl.textContent = `${draftRadius} m`;
    const selectedId = store.getSelectedId();
    if (selectedId) {
      const updated = store.updateZone(selectedId, { radiusMeters: draftRadius });
      if (updated) {
        zoneOverlays.get(selectedId)?.circle.setRadius(updated.radiusMeters);
        options.onUpdateZone?.(updated);
        notifyChange();
        renderZoneList();
        renderChildBadges();
      }
    }
  });

  addBtn.addEventListener('click', () => {
    const lat = Number.parseFloat(latInput.value);
    const lng = Number.parseFloat(lngInput.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    draftCenter = { lat, lng };
    commitNewZone(lat, lng);
    mapInstance?.panTo(draftCenter);
  });

  // Debounced Places API (New) AutocompleteSuggestion search.
  const hideSuggestions = () => {
    suggestionsBox.hidden = true;
    suggestionsBox.innerHTML = '';
  };

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim();
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    if (query.length < 3 || authFailed || !mapInstance) {
      hideSuggestions();
      return;
    }
    searchDebounceTimer = setTimeout(async () => {
      if (destroyed || query === lastAutocompleteQuery) return;
      lastAutocompleteQuery = query;
      const g = getGoogleNamespace();
      const places = g?.maps?.places;
      if (!places?.AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
        return;
      }
      try {
        if (!sessionToken && places.AutocompleteSessionToken) {
          sessionToken = new places.AutocompleteSessionToken();
        }
        const { suggestions = [] } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          sessionToken: sessionToken ?? undefined,
        });
        if (destroyed || suggestions.length === 0) {
          hideSuggestions();
          return;
        }
        suggestionsBox.innerHTML = suggestions
          .slice(0, 5)
          .map((s, idx) => {
            const label = s.placePrediction?.text?.text ?? '';
            return `<button type="button" class="aq-gf-suggestion-btn" data-gf-sidx="${idx}">${escapeHtml(label)}</button>`;
          })
          .join('');
        suggestionsBox.hidden = false;
        suggestionsBox.querySelectorAll('[data-gf-sidx]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const idx = Number((btn as HTMLElement).dataset.gfSidx);
            const prediction = suggestions[idx]?.placePrediction;
            if (!prediction?.toPlace) return;
            try {
              const place = prediction.toPlace();
              await place.fetchFields({ fields: ['location', 'displayName', 'formattedAddress'] });
              sessionToken = null;
              if (place.location) {
                const lat = place.location.lat();
                const lng = place.location.lng();
                draftCenter = { lat, lng };
                latInput.value = lat.toFixed(6);
                lngInput.value = lng.toFixed(6);
                if (!nameInput.value.trim() && place.displayName) {
                  nameInput.value = place.displayName;
                }
                mapInstance?.panTo(draftCenter);
                mapInstance?.setZoom(15);
              }
            } catch {
              sessionToken = null;
            }
            hideSuggestions();
          });
        });
      } catch {
        hideSuggestions();
      }
    }, 320);
  });

  // Register global auth failure handler so missing Cloud Billing shows a clear banner.
  const handleAuthFailure = () => {
    if (destroyed) return;
    authFailed = true;
    showFallback('auth');
    options.onAuthFailure?.();
    previousAuthFailure?.();
  };
  (globalThis as unknown as { gm_authFailure?: () => void }).gm_authFailure = handleAuthFailure;

  renderZoneList();
  renderChildBadges();

  const initMap = async () => {
    if (shouldUseFallback(apiKey, authFailed)) {
      showFallback('missing');
      return;
    }
    try {
      await loadGoogleMapsScript(apiKey, options.language ?? 'sk', options.region ?? 'SK');
      if (destroyed || authFailed) return;
      const g = getGoogleNamespace();
      if (!g?.maps?.Map) {
        showFallback('script');
        return;
      }
      const initialZone = store.getZones()[0];
      const initialChild = childLocations[0];
      const center = initialZone
        ? { lat: initialZone.lat, lng: initialZone.lng }
        : initialChild
          ? { lat: initialChild.lat, lng: initialChild.lng }
          : draftCenter;

      mapInstance = new g.maps.Map(canvasEl, {
        center,
        zoom: options.defaultZoom ?? 14,
        internalUsageAttributionIds: [GMP_ATTRIBUTION_ID],
        styles: options.theme === 'light' ? undefined : NORDIC_CARBON_MAP_STYLE,
        disableDefaultUI: false,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        gestureHandling: 'cooperative',
      });

      mapClickListener = mapInstance.addListener('click', (ev) => {
        if (!ev.latLng) return;
        const lat = ev.latLng.lat();
        const lng = ev.latLng.lng();
        draftCenter = { lat, lng };
        commitNewZone(lat, lng);
      });

      syncMapOverlays();
    } catch {
      if (!destroyed) showFallback('script');
    }
  };

  void initMap();

  return {
    getZones: () => store.getZones(),
    setZones: (nextZones: GeofenceZone[]) => {
      store.setZones(nextZones);
      renderZoneList();
      renderChildBadges();
      syncMapOverlays();
    },
    setChildLocations: (locations: ChildLocation[]) => {
      childLocations = [...locations];
      renderChildBadges();
      syncMapOverlays();
    },
    destroy: () => {
      destroyed = true;
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
      mapClickListener?.remove();
      clearZoneOverlays();
      clearChildMarkers();
      if ((globalThis as unknown as { gm_authFailure?: () => void }).gm_authFailure === handleAuthFailure) {
        (globalThis as unknown as { gm_authFailure?: () => void }).gm_authFailure = previousAuthFailure;
      }
      container.innerHTML = '';
    },
  };
}
