import { describe, it, expect, vi } from 'vitest';
import {
  ZONE_COLORS,
  MIN_RADIUS_METERS,
  MAX_RADIUS_METERS,
  clampRadius,
  getZoneCircleConfig,
  haversineMeters,
  isPointInZone,
  createGeofenceStore,
  buildMapsScriptUrl,
  shouldUseFallback,
} from '../components/GoogleGeofenceMap';

describe('GoogleGeofenceMap utilities', () => {
  it('clamps radius strictly within 50m to 2000m', () => {
    expect(clampRadius(10)).toBe(MIN_RADIUS_METERS);
    expect(clampRadius(50)).toBe(50);
    expect(clampRadius(450.7)).toBe(451);
    expect(clampRadius(5000)).toBe(MAX_RADIUS_METERS);
    expect(clampRadius(Number.NaN)).toBe(200);
  });

  it('builds Google Maps circle config with Nordic semantic colors', () => {
    const home = getZoneCircleConfig({ type: 'home', lat: 48.1486, lng: 17.1077, radiusMeters: 150 });
    expect(home.strokeColor).toBe('#15803D');
    expect(home.fillColor).toBe('#15803D');
    expect(home.radius).toBe(150);

    const school = getZoneCircleConfig({ type: 'school', lat: 48.15, lng: 17.11, radiusMeters: 300 });
    expect(school.strokeColor).toBe(ZONE_COLORS.school);
    expect(school.strokeColor).toBe('#CA8A04');

    const restricted = getZoneCircleConfig({ type: 'restricted', lat: 48.16, lng: 17.12, radiusMeters: 4000 });
    expect(restricted.strokeColor).toBe('#DC2626');
    expect(restricted.radius).toBe(MAX_RADIUS_METERS);
    expect(restricted.fillOpacity).toBeGreaterThan(home.fillOpacity);
  });

  it('computes accurate Haversine distance and zone membership', () => {
    const distance = haversineMeters(48.1486, 17.1077, 48.1486, 17.1077);
    expect(distance).toBeCloseTo(0, 5);

    const oneDegLat = haversineMeters(48.0, 17.0, 49.0, 17.0);
    expect(oneDegLat).toBeGreaterThan(110_000);
    expect(oneDegLat).toBeLessThan(112_000);

    const zone = { lat: 48.1486, lng: 17.1077, radiusMeters: 200 };
    expect(isPointInZone(48.149, 17.108, zone)).toBe(true);
    expect(isPointInZone(48.16, 17.13, zone)).toBe(false);
  });

  it('supports full geofence zone CRUD state and subscriptions', () => {
    const store = createGeofenceStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.getZones()).toEqual([]);

    const added = store.addZone({
      name: 'Domov',
      type: 'home',
      lat: 48.1486123,
      lng: 17.1077456,
      radiusMeters: 25,
    });
    expect(added.radiusMeters).toBe(MIN_RADIUS_METERS);
    expect(added.lat).toBe(48.148612);
    expect(store.getZones()).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1);

    const updated = store.updateZone(added.id, {
      name: 'Škola',
      type: 'school',
      radiusMeters: 500,
    });
    expect(updated?.name).toBe('Škola');
    expect(updated?.type).toBe('school');
    expect(updated?.radiusMeters).toBe(500);
    expect(listener).toHaveBeenCalledTimes(2);

    expect(store.deleteZone(added.id)).toBe(true);
    expect(store.deleteZone('non-existent')).toBe(false);
    expect(store.getZones()).toHaveLength(0);
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
  });

  it('activates fallback cleanly when API key is missing or gm_authFailure fired', () => {
    expect(shouldUseFallback(undefined, false)).toBe(true);
    expect(shouldUseFallback('', false)).toBe(true);
    expect(shouldUseFallback('   ', false)).toBe(true);
    expect(shouldUseFallback('configured-placeholder', true)).toBe(true);
    expect(shouldUseFallback('configured-placeholder', false)).toBe(false);

    const url = buildMapsScriptUrl('demo-placeholder', 'sk', 'SK');
    expect(url).toContain('https://maps.googleapis.com/maps/api/js?');
    expect(url).toContain('libraries=places');
    expect(url).toContain('key=demo-placeholder');
    expect(url).toContain('language=sk');
  });
});
