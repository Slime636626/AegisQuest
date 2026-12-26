import { describe, it, expect, vi } from 'vitest';
import {
  buildDefaultCategoryLimits,
  buildRoutineTemplates,
  remainingTimeColorTier,
  WEB_FILTER_PRESETS,
} from '../lib/guard-logic';
import { ParentApiClient } from '../lib/api-client';
import { createEmptyGuardState } from '../data/empty-state';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function mockJsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('Routines, Categories, Web Filters & Apple-HIG Redesign', () => {
  it('computes color-coded remaining-time tiers accurately', () => {
    expect(remainingTimeColorTier(45, 60)).toBe('green'); // 75%
    expect(remainingTimeColorTier(30, 60)).toBe('amber'); // 50%
    expect(remainingTimeColorTier(12, 60)).toBe('amber'); // 20%
    expect(remainingTimeColorTier(5, 60)).toBe('red'); // <20%
    expect(remainingTimeColorTier(0, 60)).toBe('red');
    expect(remainingTimeColorTier(0, 0)).toBe('red');
    expect(remainingTimeColorTier(0, -1)).toBe('green'); // unlimited
  });

  it('provides smart category limit presets and routine templates', () => {
    const cats = buildDefaultCategoryLimits();
    expect(cats.find((c) => c.category === 'VIDEO_GAMES')?.dailyLimitMinutes).toBe(45);
    expect(cats.find((c) => c.category === 'EDUCATIONAL')?.dailyLimitMinutes).toBe(-1);
    expect(cats.find((c) => c.category === 'SOCIAL')?.dailyLimitMinutes).toBe(30);

    const templates = buildRoutineTemplates();
    expect(templates.length).toBe(5);
    expect(templates.some((t) => t.routineId === 'tpl-school')).toBe(true);
    expect(templates.some((t) => t.routineId === 'tpl-bedtime')).toBe(true);
    expect(templates.some((t) => t.routineId === 'tpl-homework')).toBe(true);
    expect(templates.some((t) => t.routineId === 'tpl-holidays')).toBe(true);
    expect(templates.some((t) => t.routineId === 'tpl-weekend')).toBe(true);

    expect(WEB_FILTER_PRESETS.map((p) => p.id)).toEqual([
      'tiktok',
      'youtube',
      'instagram',
      'roblox',
      'discord',
      'gaming_web',
      'adult_18',
    ]);

    const empty = createEmptyGuardState();
    expect(empty.routines).toEqual([]);
    expect(empty.categoryLimits).toEqual([]);
    expect(empty.webFilter?.enabled).toBe(true);
  });

  it('calls routines CRUD, category limits, and web filter API endpoints', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ routines: [{ routineId: 'r1', name: 'Škola' }] }))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, routineId: 'r1' }, 201))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true }))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true }))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true })) as unknown as typeof fetch;

    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });
    client.setSession({ token: 'parent-jwt' });

    const list = await client.getRoutines();
    expect(list.ok).toBe(true);
    expect(list.data?.routines?.length).toBe(1);

    const saved = await client.saveRoutine({ routineId: 'r1', name: 'Škola', enabled: true });
    expect(saved.ok).toBe(true);

    const deleted = await client.deleteRoutine('r1');
    expect(deleted.ok).toBe(true);

    const cats = await client.updateCategoryLimits(buildDefaultCategoryLimits(), true);
    expect(cats.ok).toBe(true);

    const wf = await client.updateWebFilter({
      enabled: true,
      safeSearch: true,
      blockedServices: ['tiktok', 'gaming_web'],
      blockedDomains: ['poki.com'],
    });
    expect(wf.ok).toBe(true);

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:4000/api/rules/web',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer parent-jwt' }),
      }),
    );
  });
});
