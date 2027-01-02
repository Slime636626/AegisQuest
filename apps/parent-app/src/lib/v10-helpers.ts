import type { AppLimitRule, GuardState, Routine } from './guard-logic';

export const RING_RADIUS = 44;
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export type AppFilterCategory = 'all' | 'games' | 'social' | 'video' | 'edu' | 'blocked';

export interface ScreenTimeRingData {
  remainingSeconds: number;
  remainingPct: number;
  dashOffset: number;
  tier: 'safe' | 'warn' | 'danger';
}

export function computeScreenTimeRing(
  usedSeconds: number,
  limitMinutes: number,
): ScreenTimeRingData {
  const limitSeconds = Math.max(60, Math.round(limitMinutes * 60));
  const safeUsed = Math.max(0, Math.round(usedSeconds));
  const remainingSeconds = Math.max(0, limitSeconds - safeUsed);
  const remainingPct = Math.max(0, Math.min(100, Math.round((remainingSeconds / limitSeconds) * 100)));
  const dashOffset = Number((RING_CIRCUMFERENCE * (1 - remainingPct / 100)).toFixed(2));
  const tier: ScreenTimeRingData['tier'] =
    remainingPct <= 20 ? 'danger' : remainingPct <= 50 ? 'warn' : 'safe';
  return { remainingSeconds, remainingPct, dashOffset, tier };
}

function normalizeText(v: string): string {
  return v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function filterAppRulesForUi(
  rules: AppLimitRule[],
  query: string,
  category: AppFilterCategory,
): AppLimitRule[] {
  const q = normalizeText(query.trim());
  return rules.filter((rule) => {
    if (q) {
      const hay = normalizeText(`${rule.label} ${rule.packageName} ${rule.category ?? ''}`);
      if (!hay.includes(q)) return false;
    }
    if (category === 'all') return true;
    if (category === 'blocked') return Boolean(rule.blocked);
    const cat = `${rule.appCategory ?? ''} ${rule.category ?? ''}`.toUpperCase();
    if (category === 'games') return cat.includes('GAME') || cat.includes('HRY');
    if (category === 'social') return cat.includes('SOCIAL') || cat.includes('CHAT');
    if (category === 'video') return cat.includes('VIDEO') || cat.includes('MEDIA') || cat.includes('HUDB');
    if (category === 'edu') return cat.includes('EDU') || cat.includes('SCHOOL') || cat.includes('VZDEL');
    return true;
  });
}

export interface TimelineSegment {
  routineId: string;
  name: string;
  icon: string;
  startMin: number;
  endMin: number;
  leftPct: number;
  widthPct: number;
  enabled: boolean;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(1440, h * 60 + m));
}

export function computeRoutineTimelineSegments(routines: Routine[]): TimelineSegment[] {
  const out: TimelineSegment[] = [];
  for (const r of routines) {
    const tw = r.conditions.find((c) => c.type === 'TIME_WINDOW');
    if (!tw || tw.type !== 'TIME_WINDOW') continue;
    const startMin = parseMinutes(tw.start);
    const endMin = parseMinutes(tw.end);
    if (endMin > startMin) {
      out.push({
        routineId: r.routineId,
        name: r.name,
        icon: r.icon,
        startMin,
        endMin,
        leftPct: Number(((startMin / 1440) * 100).toFixed(2)),
        widthPct: Number((((endMin - startMin) / 1440) * 100).toFixed(2)),
        enabled: r.enabled,
      });
    } else if (endMin < startMin) {
      // Overnight routine (e.g. 21:00–07:00) splits cleanly into evening + morning spans
      out.push({
        routineId: r.routineId,
        name: r.name,
        icon: r.icon,
        startMin,
        endMin: 1440,
        leftPct: Number(((startMin / 1440) * 100).toFixed(2)),
        widthPct: Number((((1440 - startMin) / 1440) * 100).toFixed(2)),
        enabled: r.enabled,
      });
      out.push({
        routineId: r.routineId,
        name: r.name,
        icon: r.icon,
        startMin: 0,
        endMin,
        leftPct: 0,
        widthPct: Number(((endMin / 1440) * 100).toFixed(2)),
        enabled: r.enabled,
      });
    }
  }
  return out;
}

export function getCurrentTimeMarkerPct(date: Date = new Date()): number {
  const mins = date.getHours() * 60 + date.getMinutes();
  return Number(((mins / 1440) * 100).toFixed(2));
}

export interface CommandPaletteItem {
  id: string;
  kind: 'tab' | 'child' | 'app' | 'routine' | 'action';
  label: string;
  hint: string;
  action: string;
  payload?: string;
}

export function buildCommandPaletteItems(
  state: GuardState,
  query: string,
  locale: 'sk' | 'en' = 'sk',
): CommandPaletteItem[] {
  const items: CommandPaletteItem[] = [
    { id: 'act-add15', kind: 'action', label: '+15 min', hint: locale === 'en' ? 'Quick action' : 'Rýchla akcia', action: 'quick-add-15' },
    { id: 'act-pause', kind: 'action', label: locale === 'en' ? 'Pause / Resume' : 'Pauza / Obnoviť', hint: locale === 'en' ? 'Quick action' : 'Rýchla akcia', action: 'quick-pause-toggle' },
    { id: 'act-new-rt', kind: 'action', label: locale === 'en' ? 'New routine' : 'Nová rutina', hint: locale === 'en' ? 'Routines' : 'Rutiny', action: 'cmdk-new-routine' },
    { id: 'tab-overview', kind: 'tab', label: locale === 'en' ? 'Overview' : 'Prehľad', hint: 'Tab', action: 'cmdk-nav', payload: 'overview' },
    { id: 'tab-rules', kind: 'tab', label: locale === 'en' ? 'Limits' : 'Limity', hint: 'Tab', action: 'cmdk-nav', payload: 'rules' },
    { id: 'tab-location', kind: 'tab', label: locale === 'en' ? 'Routines' : 'Rutiny', hint: 'Tab', action: 'cmdk-nav', payload: 'location' },
    { id: 'tab-inbox', kind: 'tab', label: locale === 'en' ? 'Quests' : 'Úlohy', hint: 'Tab', action: 'cmdk-nav', payload: 'inbox' },
    { id: 'tab-shop', kind: 'tab', label: locale === 'en' ? 'Shop' : 'Obchod', hint: 'Tab', action: 'cmdk-nav', payload: 'shop' },
    { id: 'tab-devices', kind: 'tab', label: locale === 'en' ? 'Devices' : 'Zariadenia', hint: 'Tab', action: 'cmdk-nav', payload: 'devices' },
    { id: 'tab-settings', kind: 'tab', label: locale === 'en' ? 'Settings' : 'Nastavenia', hint: 'Tab', action: 'cmdk-nav', payload: 'settings' },
  ];

  for (const child of state.children) {
    items.push({
      id: `child-${child.id}`,
      kind: 'child',
      label: child.name,
      hint: `${child.age} ${locale === 'en' ? 'yrs' : 'r'}`,
      action: 'cmdk-child',
      payload: child.id,
    });
  }

  for (const rule of state.appLimits ?? []) {
    items.push({
      id: `app-${rule.packageName}`,
      kind: 'app',
      label: rule.label,
      hint: rule.blocked ? (locale === 'en' ? 'Blocked' : 'Blokované') : rule.category ?? 'App',
      action: 'cmdk-app',
      payload: rule.packageName,
    });
  }

  for (const rt of state.routines ?? []) {
    items.push({
      id: `rt-${rt.routineId}`,
      kind: 'routine',
      label: `${rt.icon} ${rt.name}`,
      hint: locale === 'en' ? 'Routine' : 'Rutina',
      action: 'cmdk-routine',
      payload: rt.routineId,
    });
  }

  const q = normalizeText(query.trim());
  if (!q) return items.slice(0, 14);
  return items.filter((it) => normalizeText(`${it.label} ${it.hint}`).includes(q)).slice(0, 14);
}
