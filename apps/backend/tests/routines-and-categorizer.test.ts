import { describe, it, expect } from 'vitest';
import { verifyCanonicalJson } from '@aegisquest/shared-core';
import {
  buildDefaultCategoryLimits,
  buildServer,
  categorizeApp,
  evaluateRoutines,
  haversineDistanceMeters,
  isInTimeWindow,
  type RoutineRecord,
} from '../src/index.js';

describe('App Categorizer, Unified Routines Engine & Web Filter', () => {
  it('categorizes Videohry distinctly from Edukatívne and covers all 7 categories', () => {
    expect(categorizeApp('com.roblox.client', 'Roblox').category).toBe('VIDEO_GAMES');
    expect(categorizeApp('com.mojang.minecraftpe', 'Minecraft').category).toBe('VIDEO_GAMES');
    expect(categorizeApp('com.supercell.brawlstars', 'Brawl Stars').category).toBe('VIDEO_GAMES');
    expect(categorizeApp('com.valvesoftware.android.steam.community', 'Steam').category).toBe('VIDEO_GAMES');

    expect(categorizeApp('com.duolingo', 'Duolingo').category).toBe('EDUCATIONAL');
    expect(categorizeApp('org.khanacademy.android', 'Khan Academy').category).toBe('EDUCATIONAL');
    expect(categorizeApp('org.scratch', 'Scratch', 'Game').category).toBe('EDUCATIONAL');
    expect(categorizeApp('com.microblink.photomath', 'Photomath').category).toBe('EDUCATIONAL');
    expect(categorizeApp('org.wikipedia', 'Wikipedia').category).toBe('EDUCATIONAL');

    expect(categorizeApp('com.zhiliaoapp.musically', 'TikTok').category).toBe('SOCIAL');
    expect(categorizeApp('com.google.android.youtube', 'YouTube').category).toBe('VIDEO_MEDIA');
    expect(categorizeApp('com.android.chrome', 'Chrome').category).toBe('BROWSERS');
    expect(categorizeApp('com.canva.editor', 'Canva').category).toBe('TOOLS_CREATIVITY');
    expect(categorizeApp('com.unknown.widget', 'Mystery App').category).toBe('OTHER');
  });

  it('builds default Slovak category limits with -1 unlimited for Educational & Tools', () => {
    const limits = buildDefaultCategoryLimits('2026-12-26T10:00:00Z');
    const byCat = Object.fromEntries(limits.map((l) => [l.category, l.dailyLimitMinutes]));
    expect(byCat.VIDEO_GAMES).toBe(45);
    expect(byCat.SOCIAL).toBe(30);
    expect(byCat.VIDEO_MEDIA).toBe(60);
    expect(byCat.BROWSERS).toBe(60);
    expect(byCat.EDUCATIONAL).toBe(-1);
    expect(byCat.TOOLS_CREATIVITY).toBe(-1);
    expect(byCat.OTHER).toBe(60);
  });

  it('evaluates overnight time windows, days, Haversine geofence, and quest/coin gates', () => {
    const lateNight = new Date('2026-12-28T22:30:00'); // Monday
    const earlyMorning = new Date('2026-12-29T02:15:00'); // Tuesday
    const afternoon = new Date('2026-12-28T14:00:00'); // Monday

    expect(isInTimeWindow('21:00', '07:00', lateNight)).toBe(true);
    expect(isInTimeWindow('21:00', '07:00', earlyMorning)).toBe(true);
    expect(isInTimeWindow('21:00', '07:00', afternoon)).toBe(false);

    const distNear = haversineDistanceMeters(48.1486, 17.1077, 48.1488, 17.1079);
    const distFar = haversineDistanceMeters(48.1486, 17.1077, 48.2000, 17.2000);
    expect(distNear).toBeLessThan(150);
    expect(distFar).toBeGreaterThan(1000);

    const routines: RoutineRecord[] = [
      {
        routineId: 'r-bedtime',
        familyId: 'fam1',
        name: 'Večierka',
        icon: '🌙',
        enabled: true,
        priority: 10,
        conditions: [
          { type: 'TIME_WINDOW', start: '21:00', end: '07:00' },
          { type: 'DAYS_OF_WEEK', days: [1, 2, 3, 4, 5] },
        ],
        actions: [
          { type: 'BLOCK_CATEGORIES', categories: ['VIDEO_GAMES', 'SOCIAL'] },
          { type: 'ENABLE_SAFE_WEB', safeSearch: true },
          { type: 'BLOCK_WEB_DOMAINS', domains: ['tiktok.com'] },
        ],
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T00:00:00Z',
      },
      {
        routineId: 'r-school',
        familyId: 'fam1',
        name: 'V škole',
        icon: '🏫',
        enabled: true,
        priority: 20,
        conditions: [{ type: 'LOCATION_GEOFENCE', zoneName: 'Škola', mode: 'INSIDE' }],
        actions: [{ type: 'ALLOW_ONLY_CATEGORIES', categories: ['EDUCATIONAL', 'TOOLS_CREATIVITY'] }],
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T00:00:00Z',
      },
      {
        routineId: 'r-reward',
        familyId: 'fam1',
        name: 'Odmena za úlohy',
        icon: '🏆',
        enabled: true,
        priority: 30,
        conditions: [{ type: 'QUEST_OR_REWARD', minQuestsCompleted: 2, minCoins: 50 }],
        actions: [
          { type: 'GRANT_REWARD', bonusMinutes: 20, coins: 10 },
          {
            type: 'OVERRIDE_APP_LIMIT',
            packageName: 'com.roblox.client',
            label: 'Roblox',
            blocked: false,
            dailyLimitMinutes: 30,
          },
        ],
        createdAt: '2026-12-26T00:00:00Z',
        updatedAt: '2026-12-26T00:00:00Z',
      },
    ];

    const nightRes = evaluateRoutines(routines, {
      now: lateNight,
      baseAppLimits: [],
      baseCategoryLimits: buildDefaultCategoryLimits(),
      installedApps: [
        { packageName: 'com.roblox.client', label: 'Roblox', category: 'Hry', appCategory: 'VIDEO_GAMES', lastDetectedAt: '' },
        { packageName: 'com.duolingo', label: 'Duolingo', category: 'Vzdelávanie', appCategory: 'EDUCATIONAL', lastDetectedAt: '' },
      ],
    });
    expect(nightRes.activeRoutineIds).toEqual(['r-bedtime']);
    expect(nightRes.blockedCategories).toEqual(expect.arrayContaining(['VIDEO_GAMES', 'SOCIAL']));
    expect(nightRes.blockedPackages).toContain('com.roblox.client');
    expect(nightRes.blockedPackages).not.toContain('com.duolingo');
    expect(nightRes.blockedWebDomains).toContain('tiktok.com');
    expect(nightRes.safeWebForced).toBe(true);

    const schoolRewardRes = evaluateRoutines(routines, {
      now: afternoon,
      location: { lat: 48.1487, lng: 17.1078 },
      geofenceZones: [
        { zoneId: 'z1', familyId: 'fam1', name: 'Škola', lat: 48.1486, lng: 17.1077, radiusMeters: 150, createdAt: '' },
      ],
      completedQuestsToday: 2,
      coinsBalance: 80,
      baseAppLimits: [],
      baseCategoryLimits: buildDefaultCategoryLimits(),
      installedApps: [
        { packageName: 'com.roblox.client', label: 'Roblox', category: 'Hry', appCategory: 'VIDEO_GAMES', lastDetectedAt: '' },
        { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', category: 'Sociálne', appCategory: 'SOCIAL', lastDetectedAt: '' },
        { packageName: 'com.duolingo', label: 'Duolingo', category: 'Vzdelávanie', appCategory: 'EDUCATIONAL', lastDetectedAt: '' },
      ],
    });
    expect(schoolRewardRes.activeRoutineIds).toEqual(['r-school', 'r-reward']);
    expect(schoolRewardRes.bonusMinutesGranted).toBe(20);
    expect(schoolRewardRes.bonusCoinsGranted).toBe(10);
    // Higher-priority reward override unlocks Roblox, while TikTok remains blocked by allow-only
    expect(schoolRewardRes.blockedPackages).toContain('com.zhiliaoapp.musically');
    expect(schoolRewardRes.blockedPackages).not.toContain('com.roblox.client');
    expect(schoolRewardRes.blockedPackages).not.toContain('com.duolingo');
  });

  it('wires /api/routines, /api/rules/categories, /api/rules/web, enriched installed-apps, overview & signed policy', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'RoutinesFam', email: 'dad@routines.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Ema', age: 10 },
        })
      ).json();
      const device = (
        await app.inject({
          method: 'POST',
          url: '/api/devices/enroll',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: {
            childId: child.childId,
            platform: 'ANDROID',
            bindingMode: 'DEVICE_1_TO_1',
            displayName: 'Ema Phone',
          },
        })
      ).json();

      // Upload installed apps -> auto-enriched with appCategory & tags
      const upload = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/installed-apps`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: {
          apps: [
            { packageName: 'com.roblox.client', label: 'Roblox', category: 'App' },
            { packageName: 'com.duolingo', label: 'Duolingo', category: 'App' },
          ],
        },
      });
      expect(upload.statusCode).toBe(200);
      const uploadedApps = upload.json().installedApps;
      expect(uploadedApps.find((a: any) => a.packageName === 'com.roblox.client').appCategory).toBe('VIDEO_GAMES');
      expect(uploadedApps.find((a: any) => a.packageName === 'com.duolingo').appCategory).toBe('EDUCATIONAL');

      // Apply category preset
      const presetRes = await app.inject({
        method: 'POST',
        url: '/api/rules/categories',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { applyPreset: true },
      });
      expect(presetRes.statusCode).toBe(200);
      expect(presetRes.json().categoryLimits).toHaveLength(7);

      // Update single category limit
      const catUpdate = await app.inject({
        method: 'POST',
        url: '/api/rules/categories',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          categoryLimits: [{ category: 'VIDEO_GAMES', dailyLimitMinutes: 0, blocked: true }],
        },
      });
      expect(catUpdate.statusCode).toBe(200);
      expect(
        catUpdate.json().categoryLimits.find((c: any) => c.category === 'VIDEO_GAMES').blocked,
      ).toBe(true);

      // Update web filter
      const webRes = await app.inject({
        method: 'POST',
        url: '/api/rules/web',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          enabled: true,
          safeSearch: true,
          blockedServices: ['tiktok', 'instagram'],
          blockedDomains: ['badsite.example'],
          allowlistDomains: ['wikipedia.org'],
          browserMode: 'ALLOWLIST_ONLY',
        },
      });
      expect(webRes.statusCode).toBe(200);
      expect(webRes.json().rules.blockedServices).toEqual(['tiktok', 'instagram']);
      expect(webRes.json().rules.allowlist).toEqual(['wikipedia.org']);
      expect(webRes.json().rules.browserMode).toBe('ALLOWLIST_ONLY');

      // Create routine (parent allowed, child forbidden)
      const childCreate = await app.inject({
        method: 'POST',
        url: '/api/routines',
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { name: 'Hack' },
      });
      expect(childCreate.statusCode).toBe(403);

      const createRes = await app.inject({
        method: 'POST',
        url: '/api/routines',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          name: 'Večierka',
          icon: '🌙',
          enabled: true,
          priority: 50,
          conditions: [{ type: 'TIME_WINDOW', start: '00:00', end: '00:00' }],
          actions: [{ type: 'BLOCK_CATEGORIES', categories: ['SOCIAL'] }],
        },
      });
      expect(createRes.statusCode).toBe(201);
      const routineId = createRes.json().routine.routineId;

      const listRes = await app.inject({
        method: 'GET',
        url: '/api/routines',
        headers: { authorization: `Bearer ${reg.token}` },
      });
      expect(listRes.statusCode).toBe(200);
      expect(listRes.json().routines).toHaveLength(1);

      // Overview & signed policy expose routines, categoryLimits, webFilter
      const overview = (
        await app.inject({
          method: 'GET',
          url: '/api/families/overview',
          headers: { authorization: `Bearer ${reg.token}` },
        })
      ).json();
      expect(overview.routines).toHaveLength(1);
      expect(overview.categoryLimits).toHaveLength(7);
      expect(overview.webFilter.blockedDomains).toEqual(['badsite.example']);

      const policyRes = await app.inject({
        method: 'GET',
        url: `/api/devices/${device.deviceId}/policy`,
        headers: { authorization: `Bearer ${child.childToken}` },
      });
      expect(policyRes.statusCode).toBe(200);
      const { snapshot, signature, serverPublicKeyPem } = policyRes.json();
      expect(verifyCanonicalJson(snapshot, signature, serverPublicKeyPem)).toBe(true);
      expect(snapshot.rules.routines).toHaveLength(1);
      expect(snapshot.rules.categoryLimits).toHaveLength(7);
      expect(snapshot.rules.webFilter.safeSearch).toBe(true);
      expect(snapshot.rules.blockedPackages).toContain('com.roblox.client');

      // Delete routine
      const delRes = await app.inject({
        method: 'DELETE',
        url: `/api/routines/${routineId}`,
        headers: { authorization: `Bearer ${reg.token}` },
      });
      expect(delRes.statusCode).toBe(200);
      const afterDel = (
        await app.inject({
          method: 'GET',
          url: '/api/routines',
          headers: { authorization: `Bearer ${reg.token}` },
        })
      ).json();
      expect(afterDel.routines).toHaveLength(0);
    } finally {
      await app.close();
    }
  });
});
