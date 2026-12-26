import { describe, it, expect } from 'vitest';
import {
  buildDefaultCategoryLimits,
  buildServer,
  evaluateRoutines,
  fetchCountryHolidays,
  isDateMatchingHolidayKind,
  type HolidayEntry,
  type RoutineRecord,
} from '../src/index.js';

describe('International Holidays Calendar & Deep Routine Editing', () => {
  it('fetches public & school holidays from OpenHolidays API when available', async () => {
    const mockFetch = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('openholidaysapi.org/PublicHolidays')) {
        return new Response(
          JSON.stringify([
            {
              id: 'pub-1',
              startDate: '2026-01-01',
              endDate: '2026-01-01',
              name: [{ language: 'EN', text: "New Year's Day" }],
            },
          ]),
          { status: 200 },
        );
      }
      if (u.includes('openholidaysapi.org/SchoolHolidays')) {
        return new Response(
          JSON.stringify([
            {
              id: 'sch-1',
              startDate: '2026-07-01',
              endDate: '2026-08-31',
              name: [{ language: 'EN', text: 'Summer Holidays' }],
            },
          ]),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const res = await fetchCountryHolidays('SK', 2026, mockFetch);
    expect(res.source).toBe('openholidays');
    expect(res.publicCount).toBe(1);
    expect(res.schoolCount).toBe(1);
    expect(res.entries[0].name).toBe("New Year's Day");
  });

  it('falls back to Nager.Date when OpenHolidays fails, and to offline defaults when all fail', async () => {
    const nagerMock = (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('openholidaysapi.org')) {
        return new Response('error', { status: 503 });
      }
      if (u.includes('date.nager.at')) {
        return new Response(
          JSON.stringify([{ date: '2026-05-01', name: 'Labour Day', localName: 'Sviatok práce' }]),
          { status: 200 },
        );
      }
      return new Response('nope', { status: 404 });
    }) as typeof fetch;

    const nagerRes = await fetchCountryHolidays('SK', 2026, nagerMock);
    expect(nagerRes.source).toBe('nager');
    expect(nagerRes.publicCount).toBe(1);
    expect(nagerRes.entries[0].startDate).toBe('2026-05-01');

    const offlineMock = (async () => {
      throw new Error('Network offline');
    }) as typeof fetch;

    const offlineSk = await fetchCountryHolidays('SK', 2026, offlineMock);
    expect(offlineSk.source).toBe('offline-fallback');
    expect(offlineSk.publicCount).toBeGreaterThanOrEqual(5);
    expect(offlineSk.schoolCount).toBeGreaterThanOrEqual(2);
    expect(offlineSk.entries.some((e) => e.name.includes('SNP'))).toBe(true);

    const offlineCz = await fetchCountryHolidays('CZ', 2026, offlineMock);
    expect(offlineCz.source).toBe('offline-fallback');
    expect(offlineCz.entries.some((e) => e.name.includes('Husa'))).toBe(true);
  });

  it('evaluates CALENDAR_DAY SKIP_ON/ONLY_ON, FAMILY_VACATION as school holiday, exact ISO weekdays & deep actions', () => {
    const holidays: HolidayEntry[] = [
      { id: 'h1', name: 'New Year', startDate: '2026-01-01', endDate: '2026-01-01', kind: 'PUBLIC_HOLIDAY', countryCode: 'SK' },
      { id: 'h2', name: 'Family Ski Trip', startDate: '2026-02-16', endDate: '2026-02-20', kind: 'FAMILY_VACATION', countryCode: 'SK' },
    ];

    expect(isDateMatchingHolidayKind('2026-01-01', holidays, 'PUBLIC_HOLIDAY')).toBe(true);
    expect(isDateMatchingHolidayKind('2026-02-18', holidays, 'SCHOOL_HOLIDAY')).toBe(true);
    expect(isDateMatchingHolidayKind('2026-02-18', holidays, 'PUBLIC_HOLIDAY')).toBe(false);

    const routines: RoutineRecord[] = [
      {
        routineId: 'r-school-morning',
        familyId: 'fam1',
        name: 'Školské dni (Po/St/Pi)',
        icon: '🎒',
        enabled: true,
        priority: 10,
        conditions: [
          { type: 'DAYS_OF_WEEK', days: [1, 3, 5] },
          { type: 'CALENDAR_DAY', publicHolidayRule: 'SKIP_ON', schoolHolidayRule: 'SKIP_ON' },
        ],
        actions: [
          { type: 'OVERRIDE_CATEGORY_LIMIT', category: 'VIDEO_GAMES', dailyLimitMinutes: 15 },
          { type: 'BLOCK_APP_PACKAGES', packages: ['com.roblox.client'] },
        ],
        createdAt: '',
        updatedAt: '',
      },
      {
        routineId: 'r-vacation-bonus',
        familyId: 'fam1',
        name: 'Prázdninový režim',
        icon: '🏖️',
        enabled: true,
        priority: 20,
        conditions: [
          { type: 'CALENDAR_DAY', publicHolidayRule: 'IGNORE', schoolHolidayRule: 'ONLY_ON' },
        ],
        actions: [
          { type: 'OVERRIDE_CATEGORY_LIMIT', category: 'VIDEO_GAMES', dailyLimitMinutes: 90 },
        ],
        createdAt: '',
        updatedAt: '',
      },
    ];

    // Normal Monday 2026-03-02 -> school morning active
    const mondayRes = evaluateRoutines(routines, {
      now: new Date('2026-03-02T10:00:00'),
      holidays,
      baseAppLimits: [],
      baseCategoryLimits: buildDefaultCategoryLimits(),
    });
    expect(mondayRes.activeRoutineIds).toEqual(['r-school-morning']);
    expect(mondayRes.blockedPackages).toContain('com.roblox.client');
    expect(
      mondayRes.effectiveCategoryLimits.find((c) => c.category === 'VIDEO_GAMES')?.dailyLimitMinutes,
    ).toBe(15);

    // Normal Tuesday 2026-03-03 -> neither active
    const tuesdayRes = evaluateRoutines(routines, {
      now: new Date('2026-03-03T10:00:00'),
      holidays,
      baseAppLimits: [],
      baseCategoryLimits: buildDefaultCategoryLimits(),
    });
    expect(tuesdayRes.activeRoutineIds).toEqual([]);

    // Wednesday during Family Ski Trip 2026-02-18 -> school skipped, vacation active
    const vacationRes = evaluateRoutines(routines, {
      now: new Date('2026-02-18T10:00:00'),
      holidays,
      baseAppLimits: [],
      baseCategoryLimits: buildDefaultCategoryLimits(),
    });
    expect(vacationRes.activeRoutineIds).toEqual(['r-vacation-bonus']);
    expect(
      vacationRes.effectiveCategoryLimits.find((c) => c.category === 'VIDEO_GAMES')?.dailyLimitMinutes,
    ).toBe(90);
  });

  it('supports /api/holidays, /api/families/calendar, and clean routine editing via POST /api/routines', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'HolidayFam', email: 'mom@holiday.local', password: 'Password123!' },
        })
      ).json();

      // Holidays endpoint
      const holRes = await app.inject({
        method: 'GET',
        url: '/api/holidays?country=SK&year=2026',
      });
      expect(holRes.statusCode).toBe(200);
      expect(holRes.json().countryCode).toBe('SK');
      expect(Array.isArray(holRes.json().entries)).toBe(true);

      // Save family calendar settings
      const calRes = await app.inject({
        method: 'POST',
        url: '/api/families/calendar',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          countryCode: 'CZ',
          familyVacations: [
            { name: 'Tatry', startDate: '2026-08-10', endDate: '2026-08-17' },
          ],
        },
      });
      expect(calRes.statusCode).toBe(200);
      expect(calRes.json().countryCode).toBe('CZ');
      expect(calRes.json().holidays).toHaveLength(1);
      expect(calRes.json().holidays[0].kind).toBe('FAMILY_VACATION');

      // Create routine
      const created = await app.inject({
        method: 'POST',
        url: '/api/routines',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          name: 'Večierka',
          icon: '🌙',
          enabled: true,
          priority: 10,
          conditions: [{ type: 'CALENDAR_DAY', publicHolidayRule: 'SKIP_ON', schoolHolidayRule: 'IGNORE' }],
          actions: [{ type: 'BLOCK_APP_PACKAGES', packages: ['com.roblox.client'] }],
        },
      });
      expect(created.statusCode).toBe(201);
      const r1 = created.json().routine;
      expect(created.json().updated).toBe(false);

      // Edit existing routine by routineId -> 200, preserves createdAt, updates fields
      const edited = await app.inject({
        method: 'POST',
        url: '/api/routines',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          routineId: r1.routineId,
          name: 'Večierka 22:00',
          priority: 25,
          enabled: false,
        },
      });
      expect(edited.statusCode).toBe(200);
      expect(edited.json().updated).toBe(true);
      const r2 = edited.json().routine;
      expect(r2.routineId).toBe(r1.routineId);
      expect(r2.createdAt).toBe(r1.createdAt);
      expect(r2.name).toBe('Večierka 22:00');
      expect(r2.priority).toBe(25);
      expect(r2.enabled).toBe(false);
    } finally {
      await app.close();
    }
  });
});
