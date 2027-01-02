import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeScreenTimeRing,
  filterAppRulesForUi,
  computeRoutineTimelineSegments,
  buildCommandPaletteItems,
} from '../lib/v10-helpers';
import { createEmptyGuardState } from '../data/empty-state';

const appPath = path.resolve(__dirname, '../app.ts');
const themePath = path.resolve(__dirname, '../styles/theme.css');

describe('v1.0.10 Action-First UX, Timeline, App Filters & Command Palette', () => {
  it('computes screen-time ring percentages, dashOffset, and semantic tiers accurately', () => {
    const safe = computeScreenTimeRing(600, 120); // 10m used of 120m
    expect(safe.tier).toBe('safe');
    expect(safe.remainingPct).toBe(92);

    const warn = computeScreenTimeRing(4200, 120); // 70m used of 120m
    expect(warn.tier).toBe('warn');

    const danger = computeScreenTimeRing(6600, 120); // 110m used of 120m
    expect(danger.tier).toBe('danger');
    expect(danger.remainingSeconds).toBe(600);
  });

  it('filters app rules by search query and category chips', () => {
    const rules = [
      { packageName: 'com.roblox.client', label: 'Roblox', appCategory: 'VIDEO_GAMES' as const, blocked: false, dailyLimitMinutes: 45 },
      { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', appCategory: 'SOCIAL' as const, blocked: true, dailyLimitMinutes: 0 },
      { packageName: 'org.khanacademy.android', label: 'Khan Academy', appCategory: 'EDUCATIONAL' as const, blocked: false, dailyLimitMinutes: -1 },
    ];
    expect(filterAppRulesForUi(rules, 'rob', 'all')).toHaveLength(1);
    expect(filterAppRulesForUi(rules, '', 'games')).toHaveLength(1);
    expect(filterAppRulesForUi(rules, '', 'social')).toHaveLength(1);
    expect(filterAppRulesForUi(rules, '', 'edu')).toHaveLength(1);
    expect(filterAppRulesForUi(rules, '', 'blocked').map((r) => r.label)).toEqual(['TikTok']);
  });

  it('computes 24h routine timeline segments including overnight splits', () => {
    const segments = computeRoutineTimelineSegments([
      {
        routineId: 'school',
        name: 'Škola',
        icon: '🎓',
        enabled: true,
        priority: 90,
        conditions: [{ type: 'TIME_WINDOW', start: '08:00', end: '14:00' }],
        actions: [],
      },
      {
        routineId: 'bed',
        name: 'Večierka',
        icon: '🌙',
        enabled: true,
        priority: 100,
        conditions: [{ type: 'TIME_WINDOW', start: '21:00', end: '07:00' }],
        actions: [],
      },
    ]);
    expect(segments).toHaveLength(3);
    expect(segments[0].leftPct).toBeCloseTo(33.33, 1);
    expect(segments[1].startMin).toBe(1260);
    expect(segments[2].endMin).toBe(420);
  });

  it('builds searchable command palette entries for tabs, children, apps, routines, and quick actions', () => {
    const state = createEmptyGuardState('sk');
    state.children = [{ id: 'c1', name: 'Samuel', age: 16, zone: 'Domov', sharedPool: { usedMinutes: 30, limitMinutes: 120 }, devices: [] }];
    state.appLimits = [{ packageName: 'com.roblox.client', label: 'Roblox', blocked: false, dailyLimitMinutes: 45 }];
    const items = buildCommandPaletteItems(state, 'sam', 'sk');
    expect(items.some((i) => i.label === 'Samuel')).toBe(true);
    const all = buildCommandPaletteItems(state, '', 'sk');
    expect(all.some((i) => i.action === 'quick-add-15')).toBe(true);
  });

  it('wires all v1.0.10 classes and features while keeping style=" <= 15', () => {
    const css = fs.readFileSync(themePath, 'utf8');
    for (const cls of [
      '.action-queue',
      '.time-ring-wrap',
      '.quick-actions-bar',
      '.filter-bar',
      '.timeline-24h',
      '.cmdk-dialog',
      '.topbar-cmdk-btn',
    ]) {
      expect(css).toContain(cls);
    }

    const appSrc = fs.readFileSync(appPath, 'utf8');
    expect(appSrc).toContain('action-queue');
    expect(appSrc).toContain('time-ring-svg');
    expect(appSrc).toContain('data-role="app-search"');
    expect(appSrc).toContain('timeline-24h');
    expect(appSrc).toContain('cmdk-dialog');
    expect(appSrc).toContain('quick-add-15');
    expect(appSrc).toContain('quick-pause-toggle');
    expect(appSrc).not.toContain('✨');
    const styleCount = (appSrc.match(/style="/g) ?? []).length;
    expect(styleCount).toBeLessThanOrEqual(15);
  });
});
