import { describe, it, expect, beforeEach } from 'vitest';
import {
  THEME_STORAGE_KEY,
  loadThemePreference,
  saveThemePreference,
  resolveTheme,
} from '../lib/theme';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('Theme preference & resolution', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: mem,
      configurable: true,
    });
  });

  it('resolves all 6 preference x system combinations accurately', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
  });

  it('defaults to system and persists dark/light/system round-trip', () => {
    expect(loadThemePreference()).toBe('system');

    saveThemePreference('light');
    expect(mem.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(loadThemePreference()).toBe('light');

    saveThemePreference('dark');
    expect(mem.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(loadThemePreference()).toBe('dark');

    saveThemePreference('system');
    expect(loadThemePreference()).toBe('system');

    mem.setItem(THEME_STORAGE_KEY, 'invalid-value');
    expect(loadThemePreference()).toBe('system');
  });
});
