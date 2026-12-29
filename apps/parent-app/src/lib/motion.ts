/**
 * Lightweight, zero-dependency UX & Motion Craft helpers for AegisQuest Guard (Web).
 *
 * Strictly adheres to .agents/rules/ui-design-system.md (Sections 12 & 13):
 * - Snappy 120–240ms durations (never exceeding 300ms for routine UI controls)
 * - GPU-composited properties only (transform, opacity)
 * - Respects prefers-reduced-motion and fine-pointer hover media queries
 * - Postel's Law forgiving input normalization
 */

export const UNDO_DURATION_MS = 5_000;
export const KPI_ROLL_DURATION_MS = 220;
export const CONSENT_STORAGE_KEY = 'aegisquest_consent';
export const CONSENT_LOG_STORAGE_KEY = 'aegisquest_consent_log';

export function formatRelativeTime(
  timestampMs: number,
  locale: 'sk' | 'en' = 'sk',
  nowMs: number = Date.now(),
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) {
    return locale === 'en' ? 'Just now' : 'Práve teraz';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return locale === 'en' ? `${diffMin} min ago` : `Pred ${diffMin} min`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return locale === 'en' ? `${diffHours} h ago` : `Pred ${diffHours} h`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return locale === 'en' ? 'Yesterday' : 'Včera';
  }
  return locale === 'en' ? `${diffDays} days ago` : `Pred ${diffDays} d`;
}

export interface ConsentLogEntry {
  decision: 'essential' | 'accepted';
  timestampIso: string;
  policyVersion: string;
  categories: {
    essential: true;
    analytics: boolean;
  };
}

export function buildConsentLogEntry(
  decision: 'essential' | 'accepted',
  policyVersion = '1.0.9',
  nowIso: string = new Date().toISOString(),
): ConsentLogEntry {
  return {
    decision,
    timestampIso: nowIso,
    policyVersion,
    categories: {
      essential: true,
      analytics: decision === 'accepted',
    },
  };
}

export function saveConsentLog(
  decision: 'essential' | 'accepted',
  policyVersion = '1.0.9',
): ConsentLogEntry {
  const entry = buildConsentLogEntry(decision, policyVersion);
  try {
    globalThis.localStorage?.setItem(CONSENT_STORAGE_KEY, decision);
    globalThis.localStorage?.setItem(CONSENT_LOG_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage errors
  }
  return entry;
}

export function resetConsentLog(): void {
  try {
    globalThis.localStorage?.removeItem(CONSENT_STORAGE_KEY);
    globalThis.localStorage?.removeItem(CONSENT_LOG_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function normalizeDomainInput(raw: string): string {
  let value = (raw ?? '').trim().toLowerCase();
  if (!value) return '';
  value = value.replace(/^https?:\/\//i, '');
  value = value.split(/[/?#]/)[0] ?? '';
  value = value.replace(/:\d+$/, '');
  value = value.replace(/^www\./i, '');
  value = value.replace(/\.+$/, '');
  return value.trim();
}

export function normalizeEmailInput(raw: string): string {
  return (raw ?? '').trim().toLowerCase();
}

export function prefersReducedMotion(): boolean {
  if (typeof globalThis.matchMedia !== 'function') return false;
  return globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface UndoEntry {
  kind: 'routine' | 'blocked-domain' | 'shop-reward';
  label: string;
  restore: () => void;
  expiresAtMs: number;
}

export function createUndoEntry(
  kind: UndoEntry['kind'],
  label: string,
  restore: () => void,
  nowMs: number = Date.now(),
  durationMs: number = UNDO_DURATION_MS,
): UndoEntry {
  return {
    kind,
    label,
    restore,
    expiresAtMs: nowMs + durationMs,
  };
}

export function isUndoActive(entry: UndoEntry | null, nowMs: number = Date.now()): boolean {
  return entry !== null && nowMs <= entry.expiresAtMs;
}

export function animateKpiCounters(
  root: HTMLElement,
  previousValues: Map<string, number>,
): void {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('.kpi-value'));
  if (nodes.length === 0) return;

  nodes.forEach((node, idx) => {
    const rawText = (node.textContent ?? '').trim();
    if (!/^\d+$/.test(rawText)) return;
    const target = Number(rawText);
    const key = node.dataset.kpiKey ?? `kpi-${idx}`;
    const prev = previousValues.get(key);
    previousValues.set(key, target);

    if (prev === undefined || prev === target || prefersReducedMotion()) return;
    if (typeof globalThis.requestAnimationFrame !== 'function') return;

    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / KPI_ROLL_DURATION_MS);
      const eased = 1 - (1 - progress) ** 3;
      const val = Math.round(prev + (target - prev) * eased);
      node.textContent = String(val);
      if (progress < 1) {
        globalThis.requestAnimationFrame(tick);
      } else {
        node.textContent = String(target);
      }
    };
    globalThis.requestAnimationFrame(tick);
  });
}

export function attachCardSpotlight(root: HTMLElement): () => void {
  if (typeof globalThis.matchMedia !== 'function') return () => undefined;
  const fineHover = globalThis.matchMedia('(hover: hover) and (pointer: fine)');
  if (!fineHover.matches || prefersReducedMotion()) return () => undefined;

  const onMove = (event: PointerEvent) => {
    const target = event.target as HTMLElement | null;
    const card = target?.closest<HTMLElement>('.card, .kpi-card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--spot-x', `${Math.round(event.clientX - rect.left)}px`);
    card.style.setProperty('--spot-y', `${Math.round(event.clientY - rect.top)}px`);
  };

  root.addEventListener('pointermove', onMove, { passive: true });
  return () => {
    root.removeEventListener('pointermove', onMove);
  };
}
