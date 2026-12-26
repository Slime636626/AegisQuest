import { describe, it, expect, vi } from 'vitest';
import {
  SUPPORTED_COUNTRIES,
  buildRoutineTemplates,
  isDateMatchingHolidayKind,
  upsertRoutine,
  type HolidayEntry,
} from '../lib/guard-logic';
import {
  createEmptyRoutineDraft,
  routineToDraft,
  draftToRoutine,
} from '../lib/routine-editor';
import { ParentApiClient } from '../lib/api-client';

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

describe('Routine Editor & International Holidays', () => {
  it('provides 5 templates including Holidays and Weekend plus supported countries', () => {
    const templates = buildRoutineTemplates();
    expect(templates.length).toBe(5);
    expect(templates.some((t) => t.routineId === 'tpl-holidays')).toBe(true);
    expect(templates.some((t) => t.routineId === 'tpl-weekend')).toBe(true);
    expect(SUPPORTED_COUNTRIES.some((c) => c.code === 'SK')).toBe(true);
    expect(SUPPORTED_COUNTRIES.some((c) => c.code === 'CZ')).toBe(true);
    expect(SUPPORTED_COUNTRIES.some((c) => c.code === 'US')).toBe(true);
  });

  it('matches PUBLIC_HOLIDAY, SCHOOL_HOLIDAY, and FAMILY_VACATION accurately', () => {
    const entries: HolidayEntry[] = [
      {
        id: 'pub-1',
        name: 'Christmas',
        startDate: '2026-12-24',
        endDate: '2026-12-26',
        kind: 'PUBLIC_HOLIDAY',
        countryCode: 'SK',
      },
      {
        id: 'fam-1',
        name: 'Family Trip',
        startDate: '2026-08-10',
        endDate: '2026-08-17',
        kind: 'FAMILY_VACATION',
        countryCode: 'SK',
      },
    ];

    expect(isDateMatchingHolidayKind('2026-12-25', entries, 'PUBLIC_HOLIDAY')).toBe(true);
    expect(isDateMatchingHolidayKind('2026-12-27', entries, 'PUBLIC_HOLIDAY')).toBe(false);
    expect(isDateMatchingHolidayKind('2026-08-12', entries, 'SCHOOL_HOLIDAY')).toBe(true);
    expect(isDateMatchingHolidayKind('2026-08-12', entries, 'FAMILY_VACATION')).toBe(true);
  });

  it('round-trips routine drafts with exact weekdays, holiday rules, and upserts edits', () => {
    const draft = createEmptyRoutineDraft();
    draft.name = 'Custom Study';
    draft.selectedDays = [1, 3, 5];
    draft.publicHolidayRule = 'SKIP_ON';
    draft.schoolHolidayRule = 'ONLY_ON';
    draft.categoryMode = 'BLOCK';
    draft.targetCategories = ['VIDEO_GAMES'];
    draft.bonusMinutes = 25;
    draft.bonusCoins = 40;

    const saved = draftToRoutine(draft);
    const reloaded = routineToDraft(saved, false);
    expect(reloaded.isNew).toBe(false);
    expect(reloaded.routineId).toBe(saved.routineId);
    expect(reloaded.selectedDays).toEqual([1, 3, 5]);
    expect(reloaded.publicHolidayRule).toBe('SKIP_ON');
    expect(reloaded.schoolHolidayRule).toBe('ONLY_ON');
    expect(reloaded.categoryMode).toBe('BLOCK');
    expect(reloaded.targetCategories).toEqual(['VIDEO_GAMES']);
    expect(reloaded.bonusMinutes).toBe(25);
    expect(reloaded.bonusCoins).toBe(40);

    const list1 = upsertRoutine([], saved);
    expect(list1).toHaveLength(1);
    const list2 = upsertRoutine(list1, { ...saved, name: 'Custom Study Edited' });
    expect(list2).toHaveLength(1);
    expect(list2[0].name).toBe('Custom Study Edited');
  });

  it('calls GET /api/holidays and POST /api/families/calendar', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          countryCode: 'SK',
          year: 2026,
          source: 'openholidays',
          entries: [
            {
              id: 'h1',
              name: 'New Year',
              startDate: '2026-01-01',
              endDate: '2026-01-01',
              kind: 'PUBLIC_HOLIDAY',
              countryCode: 'SK',
            },
          ],
        }),
      )
      .mockResolvedValueOnce(mockJsonResponse({ ok: true })) as unknown as typeof fetch;

    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });
    client.setSession({ token: 'parent-jwt' });

    const holidays = await client.getHolidays('sk', 2026);
    expect(holidays.ok).toBe(true);
    expect(holidays.data?.entries[0].name).toBe('New Year');

    const cal = await client.saveCalendarSettings('SK', []);
    expect(cal.ok).toBe(true);
    expect(fetchImpl).toHaveBeenLastCalledWith(
      'http://localhost:4000/api/families/calendar',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer parent-jwt' }),
      }),
    );
  });
});
