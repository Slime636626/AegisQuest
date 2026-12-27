export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'aegisquest_theme';
export const DARK_THEME_COLOR = '#141413';
export const LIGHT_THEME_COLOR = '#F7F6F2';

let activeMediaQuery: MediaQueryList | null = null;
let activeMediaListener: ((event: MediaQueryListEvent) => void) | null = null;

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function loadThemePreference(): ThemePreference {
  try {
    const raw = globalThis.localStorage?.getItem(THEME_STORAGE_KEY);
    return isThemePreference(raw) ? raw : 'system';
  } catch {
    return 'system';
  }
}

export function saveThemePreference(pref: ThemePreference): void {
  try {
    globalThis.localStorage?.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function resolveTheme(
  pref: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (pref === 'light') return 'light';
  if (pref === 'dark') return 'dark';
  return systemPrefersDark ? 'dark' : 'light';
}

function getSystemPrefersDark(): boolean {
  if (typeof globalThis.matchMedia !== 'function') return true;
  return globalThis.matchMedia('(prefers-color-scheme: dark)').matches;
}

function setDocumentTheme(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = resolved;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }
}

function clearSystemThemeListener(): void {
  if (activeMediaQuery && activeMediaListener) {
    if (typeof activeMediaQuery.removeEventListener === 'function') {
      activeMediaQuery.removeEventListener('change', activeMediaListener);
    } else if (typeof activeMediaQuery.removeListener === 'function') {
      activeMediaQuery.removeListener(activeMediaListener);
    }
  }
  activeMediaQuery = null;
  activeMediaListener = null;
}

export function applyThemeToDocument(pref: ThemePreference): ResolvedTheme {
  clearSystemThemeListener();
  const resolved = resolveTheme(pref, getSystemPrefersDark());
  setDocumentTheme(resolved);

  if (pref === 'system' && typeof globalThis.matchMedia === 'function') {
    const mq = globalThis.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => {
      setDocumentTheme(resolveTheme('system', event.matches));
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', listener);
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(listener);
    }
    activeMediaQuery = mq;
    activeMediaListener = listener;
  }

  return resolved;
}
