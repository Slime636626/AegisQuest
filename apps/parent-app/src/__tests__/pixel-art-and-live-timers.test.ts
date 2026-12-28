import { describe, it, expect, vi } from 'vitest';
import {
  PIXEL_COSMETIC_IDS,
  renderCosmeticSpriteSvg,
  renderPixelHeroSvg,
} from '../components/pixel-art';
import { formatLiveCountdown } from '../lib/guard-logic';
import { mountGoogleGeofenceMap } from '../components/GoogleGeofenceMap';

describe('16-bit Nordic Pixel Art, Live Timers & GPS Geofence Locator', () => {
  const forbiddenNavy1 = `${'#'}0f172a`;
  const forbiddenNavy2 = `${'#'}1e1b4b`;

  it('renders all 14 cosmetic pixel sprites and composite hero SVG cleanly with crispEdges and zero dark navy', () => {
    expect(PIXEL_COSMETIC_IDS.length).toBeGreaterThanOrEqual(14);
    for (const id of PIXEL_COSMETIC_IDS) {
      const svg = renderCosmeticSpriteSvg(id, 48);
      expect(svg).toContain('<svg');
      expect(svg).toContain('shape-rendering="crispEdges"');
      expect(svg.toLowerCase()).not.toContain(forbiddenNavy1);
      expect(svg.toLowerCase()).not.toContain(forbiddenNavy2);
    }

    const hero = renderPixelHeroSvg(
      {
        baseClass: 'KNIGHT',
        equippedHat: 'hat_crown',
        equippedOutfit: 'outfit_royal',
        equippedPet: 'pet_dragon',
        equippedAura: 'aura_gold',
      },
      64,
    );
    expect(hero).toContain('<svg');
    expect(hero).toContain('shape-rendering="crispEdges"');
    expect(hero.toLowerCase()).not.toContain(forbiddenNavy1);
    expect(hero.toLowerCase()).not.toContain(forbiddenNavy2);
  });

  it('formats live countdown timers accurately', () => {
    expect(formatLiveCountdown(3661)).toBe('1h 01m 01s');
    expect(formatLiveCountdown(125)).toBe('02:05');
    expect(formatLiveCountdown(0)).toBe('00:00');
    expect(formatLiveCountdown(-15)).toBe('00:00');
  });

  it('triggers browser geolocation from GPS button and updates lat/lng inputs', () => {
    const mockGetCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: 48.148612,
          longitude: 17.107745,
          accuracy: 14,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
      } as GeolocationPosition);
    });

    const origNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      value: { geolocation: { getCurrentPosition: mockGetCurrentPosition } },
      configurable: true,
    });

    const makeEl = () => {
      const listeners = new Map<string, Array<() => void>>();
      return {
        value: '',
        textContent: '',
        disabled: false,
        innerHTML: '',
        hidden: false,
        style: {} as Record<string, string>,
        dataset: {} as Record<string, string>,
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
          toggle: vi.fn(),
        },
        addEventListener: (ev: string, fn: () => void) => {
          const list = listeners.get(ev) ?? [];
          list.push(fn);
          listeners.set(ev, list);
        },
        removeEventListener: vi.fn(),
        setAttribute: vi.fn(),
        appendChild: vi.fn(),
        click: () => {
          for (const fn of listeners.get('click') ?? []) fn();
        },
      };
    };

    const bySelector: Record<string, ReturnType<typeof makeEl>> = {
      '[data-gf-search]': makeEl(),
      '[data-gf-suggestions]': makeEl(),
      '[data-gf-banner]': makeEl(),
      '[data-gf-canvas]': makeEl(),
      '[data-gf-children]': makeEl(),
      '[data-gf-name]': makeEl(),
      '[data-gf-lat]': makeEl(),
      '[data-gf-lng]': makeEl(),
      '[data-gf-radius]': makeEl(),
      '[data-gf-radius-val]': makeEl(),
      '[data-gf-add]': makeEl(),
      '[data-gf-gps]': makeEl(),
      '[data-gf-gps-status]': makeEl(),
      '[data-gf-list]': makeEl(),
    };

    const container = {
      innerHTML: '',
      querySelector: (sel: string) => bySelector[sel] ?? null,
      querySelectorAll: () => [],
    } as unknown as HTMLElement;

    const origDocument = (globalThis as { document?: unknown }).document;
    Object.defineProperty(globalThis, 'document', {
      value: {
        getElementById: () => ({ id: 'aq-geofence-map-styles' }),
        createElement: makeEl,
        head: { appendChild: vi.fn() },
      },
      configurable: true,
    });

    const handle = mountGoogleGeofenceMap(container, { apiKey: '' });
    bySelector['[data-gf-gps]'].click();

    expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1);
    expect(bySelector['[data-gf-lat]'].value).toBe('48.148612');
    expect(bySelector['[data-gf-lng]'].value).toBe('17.107745');
    expect(bySelector['[data-gf-gps-status]'].textContent).toContain('±14m');

    handle.destroy();
    Object.defineProperty(globalThis, 'document', { value: origDocument, configurable: true });
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
  });
});
