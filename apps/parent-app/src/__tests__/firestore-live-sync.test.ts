import { describe, it, expect } from 'vitest';
import {
  createInitialAndroidFamily,
  androidStateToGuardState,
  applyAppLimits,
  applyChildDailyLimit,
  applyTimeRequestDecision,
  applyAddStarterPack,
  applyUpsertShopReward,
  applyDeleteShopReward,
  buildShopStarterPack,
  applyAddChild,
  applyDailyLimitToAllChildren,
  adjustDailyLimitForAllChildren,
  applyChildAppOverride,
  applyAppLimitsToAllChildren,
  applyGrantTimeGemsToAllChildren,
  applyUpdateChildProfile,
  applyRemoveChild,
  applyRecommendedCategoryLimits,
} from '../lib/firestore-state-adapter';
import {
  ANDROID_APK_URL,
  WINDOWS_ZIP_URL,
  LINUX_TAR_URL,
  GITHUB_RELEASES_BASE,
  getEnrollmentCommand,
} from '../lib/guard-logic';

describe('Firestore Live Sync Adapter & GitHub Release Downloads', () => {
  it('maps Android stateJson bidirectionally while preserving Android-only fields', () => {
    const raw = createInitialAndroidFamily('uid-1', 'parent@test.sk', 'Test Family', 'Alex', 10);
    raw.holidays = [{ id: 'h1', name: 'Summer', startDate: '2026-07-01', endDate: '2026-08-31', kind: 'SCHOOL_HOLIDAY', countryCode: 'SK' }];
    raw.appRules = [
      {
        packageName: 'com.google.android.youtube',
        label: 'YouTube',
        category: 'Video',
        blocked: true,
        dailyCapMinutes: 0,
        usedMinutesToday: 12,
      },
    ];
    raw.alerts = [
      {
        id: 'tr-1',
        type: 'TIME_REQUEST',
        childId: String((raw.children as Array<Record<string, unknown>>)[0].id),
        targetPackageName: 'com.google.android.youtube',
        targetAppLabel: 'YouTube',
        requestedMinutes: 15,
        message: 'One more video',
        resolved: false,
      },
    ];

    const guard = androidStateToGuardState(raw, 'sk');
    expect(guard.children).toHaveLength(1);
    expect(guard.children[0].cosmeticGems).toBe(50);
    expect(guard.installedApps?.[0].packageName).toBe('com.google.android.youtube');
    expect(guard.appLimits?.[0].blocked).toBe(true);
    expect(guard.askRequests).toHaveLength(1);
    expect(guard.totpSecret?.length).toBeGreaterThanOrEqual(16);

    const childId = guard.children[0].id;
    const afterDaily = applyChildDailyLimit(raw, childId, 90, 'parent@test.sk');
    expect((afterDaily.children as Array<Record<string, unknown>>)[0].dailyLimitMinutes).toBe(90);
    expect((afterDaily.children as Array<Record<string, unknown>>)[0].cosmeticGems).toBe(50);
    expect((afterDaily.children as Array<Record<string, unknown>>)[0].avatar).toBeTruthy();
    expect(afterDaily.holidays).toEqual(raw.holidays);
    expect(afterDaily.totpSecret).toBe(raw.totpSecret);

    const afterApp = applyAppLimits(
      afterDaily,
      [{ packageName: 'com.google.android.youtube', label: 'YouTube', blocked: false, dailyLimitMinutes: 30 }],
      'parent@test.sk',
    );
    expect((afterApp.appRules as Array<Record<string, unknown>>)[0].dailyCapMinutes).toBe(30);

    const afterApprove = applyTimeRequestDecision(afterApp, 'tr-1', true, 'parent@test.sk');
    expect((afterApprove.alerts as Array<Record<string, unknown>>)[0].resolved).toBe(true);
    expect((afterApprove.appRules as Array<Record<string, unknown>>)[0].dailyCapMinutes).toBe(45);
    expect((afterApprove.appRules as Array<Record<string, unknown>>)[0].blocked).toBe(false);
    expect((afterApprove.auditLog as Array<Record<string, unknown>>).length).toBeGreaterThanOrEqual(3);
  });

  it('uses GitHub Release download URLs with zero adb shell commands', () => {
    expect(ANDROID_APK_URL).toBe(`${GITHUB_RELEASES_BASE}/AegisQuest-android.apk`);
    expect(WINDOWS_ZIP_URL).toBe(`${GITHUB_RELEASES_BASE}/AegisQuest-windows-x64.zip`);
    expect(LINUX_TAR_URL).toBe(`${GITHUB_RELEASES_BASE}/AegisQuest-linux-x64.tar.gz`);

    for (const p of ['android', 'windows', 'linux', 'apple', 'smart-tv'] as const) {
      const info = getEnrollmentCommand(p);
      expect(info.command.toLowerCase()).not.toContain('adb ');
      expect(info.hint.toLowerCase()).not.toContain('adb ');
    }
  });

  it('handles Android kind TIME_REQUEST, Starter Pack CRUD, and preserves appRule metadata', () => {
    const raw = createInitialAndroidFamily('uid-2', 'parent@test.sk', 'Test Family', 'Alex', 9);
    const childId = String((raw.children as Array<Record<string, unknown>>)[0].id);
    raw.appRules = [
      {
        packageName: 'com.roblox.client',
        label: 'Roblox',
        category: 'Videohry',
        appCategory: 'VIDEO_GAMES',
        tags: ['Hra'],
        isInstalled: true,
        isSystemApp: false,
        usedMinutesToday: 18,
        childSelfCapMinutes: 30,
        blocked: false,
        dailyCapMinutes: 45,
      },
    ];
    raw.alerts = [
      {
        id: 'tr-kind-1',
        kind: 'TIME_REQUEST',
        childId,
        requestedMinutes: 20,
        message: 'Prosím viac času',
        timestampMs: 1_735_000_000_000,
        resolved: false,
      },
    ];

    const guard = androidStateToGuardState(raw, 'sk');
    expect(guard.askRequests).toHaveLength(1);
    expect(guard.askRequests[0].appName).toBe('Denný limit');
    expect(guard.askRequests[0].requestedMinutes).toBe(20);

    const updatedApps = applyAppLimits(
      raw,
      [{ packageName: 'com.roblox.client', label: 'Roblox', blocked: true, dailyLimitMinutes: 0 }],
      'parent@test.sk',
    );
    const roblox = (updatedApps.appRules as Array<Record<string, unknown>>)[0];
    expect(roblox.blocked).toBe(true);
    expect(roblox.dailyCapMinutes).toBe(0);
    expect(roblox.usedMinutesToday).toBe(18);
    expect(roblox.childSelfCapMinutes).toBe(30);
    expect(roblox.appCategory).toBe('VIDEO_GAMES');

    // Starter pack adds 5 rewards and prevents duplicates on second call
    expect(buildShopStarterPack('sk')).toHaveLength(5);
    const withPack1 = applyAddStarterPack(updatedApps, 'sk', 'parent@test.sk');
    expect((withPack1.rewards as Array<Record<string, unknown>>)).toHaveLength(5);
    const withPack2 = applyAddStarterPack(withPack1, 'sk', 'parent@test.sk');
    expect((withPack2.rewards as Array<Record<string, unknown>>)).toHaveLength(5);

    // Edit & delete reward
    const edited = applyUpsertShopReward(
      withPack2,
      { id: 'sp-15m', title: '+20 min bonus', description: 'Updated', costCoins: 25, bonusMinutes: 20, redeemedCount: 0 },
      'parent@test.sk',
    );
    const editedItem = (edited.rewards as Array<Record<string, unknown>>).find((r) => r.id === 'sp-15m');
    expect(editedItem?.title).toBe('+20 min bonus');
    expect(editedItem?.costCoins).toBe(25);

    const deleted = applyDeleteShopReward(edited, 'sp-15m', 'parent@test.sk');
    expect((deleted.rewards as Array<Record<string, unknown>>)).toHaveLength(4);
  });

  it('supports bulk limits, per-child app overrides, Time Gems grants, and child profile edit/remove', () => {
    let raw = createInitialAndroidFamily('uid-3', 'parent@test.sk', 'Test Family', 'Mia', 11);
    raw = applyAddChild(raw, 'Leo', 8, 'parent@test.sk');
    const children = raw.children as Array<Record<string, unknown>>;
    expect(children).toHaveLength(2);
    const miaId = String(children[0].id);
    const leoId = String(children[1].id);
    raw.selectedChildId = miaId;

    raw = applyDailyLimitToAllChildren(raw, 90, 'parent@test.sk');
    expect((raw.children as Array<Record<string, unknown>>).map((c) => c.dailyLimitMinutes)).toEqual([90, 90]);

    raw = adjustDailyLimitForAllChildren(raw, -100, 'parent@test.sk');
    expect((raw.children as Array<Record<string, unknown>>).map((c) => c.dailyLimitMinutes)).toEqual([15, 15]);

    raw = applyGrantTimeGemsToAllChildren(raw, 25, 'parent@test.sk');
    expect((raw.children as Array<Record<string, unknown>>).map((c) => c.coins)).toEqual([25, 25]);

    raw = applyChildAppOverride(
      raw,
      miaId,
      { packageName: 'com.roblox.client', label: 'Roblox', blocked: true, dailyLimitMinutes: 0 },
      'parent@test.sk',
    );
    expect((raw.appRules as Array<Record<string, unknown>>)[0].blocked).toBe(true);
    const mapped = androidStateToGuardState(raw, 'sk');
    expect(mapped.children.find((c) => c.id === miaId)?.appOverrides?.[0].blocked).toBe(true);

    raw = applyAppLimitsToAllChildren(
      raw,
      [{ packageName: 'com.roblox.client', label: 'Roblox', blocked: false, dailyLimitMinutes: 45 }],
      'parent@test.sk',
    );
    expect((raw.appRules as Array<Record<string, unknown>>)[0].dailyCapMinutes).toBe(45);
    const leoOverrides = (raw.children as Array<Record<string, unknown>>).find((c) => String(c.id) === leoId)?.appOverrides as Array<Record<string, unknown>>;
    expect(leoOverrides[0].dailyCapMinutes).toBe(45);

    raw = applyUpdateChildProfile(raw, leoId, 'Leonard', 9, 'parent@test.sk');
    expect((raw.children as Array<Record<string, unknown>>).find((c) => String(c.id) === leoId)?.name).toBe('Leonard');

    raw = applyRemoveChild(raw, leoId, 'parent@test.sk');
    expect(raw.children as Array<Record<string, unknown>>).toHaveLength(1);
  });

  it('never auto-blocks unlimited apps with dailyCapMinutes: 0 and preserves unlimited round-trip', () => {
    const raw = createInitialAndroidFamily('uid-unlim', 'parent@test.sk', 'Test Family', 'Maja', 10);
    const childId = String((raw.children as Array<Record<string, unknown>>)[0].id);
    raw.appRules = [
      {
        packageName: 'org.khanacademy.android',
        label: 'Khan Academy',
        category: 'Edukatívne',
        appCategory: 'EDUCATIONAL',
        blocked: false,
        unlimited: true,
        dailyCapMinutes: 0,
      },
    ];

    const mapped = androidStateToGuardState(raw, 'sk');
    const rule = mapped.appLimits?.[0];
    expect(rule?.blocked).toBe(false);
    expect(rule?.unlimited).toBe(true);
    expect(rule?.dailyLimitMinutes).toBe(-1);

    const afterApply = applyAppLimits(raw, [rule!], 'parent@test.sk');
    const saved = (afterApply.appRules as Array<Record<string, unknown>>)[0];
    expect(saved.blocked).toBe(false);
    expect(saved.unlimited).toBe(true);
    expect(saved.dailyCapMinutes).toBe(0);

    const afterOverride = applyChildAppOverride(afterApply, childId, rule!, 'parent@test.sk');
    const childOverrides = (afterOverride.children as Array<Record<string, unknown>>)[0].appOverrides as Array<Record<string, unknown>>;
    expect(childOverrides[0].blocked).toBe(false);
    expect(childOverrides[0].unlimited).toBe(true);
    expect(childOverrides[0].dailyCapMinutes).toBe(0);
  });

  it('applies recommended category limits to categoryLimits and categorized apps', () => {
    const raw = createInitialAndroidFamily('uid-rec', 'parent@test.sk', 'Test Family', 'Adam', 12);
    raw.appRules = [
      { packageName: 'com.roblox.client', label: 'Roblox', appCategory: 'VIDEO_GAMES', blocked: false, unlimited: true, dailyCapMinutes: 0 },
      { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', appCategory: 'SOCIAL', blocked: false, unlimited: true, dailyCapMinutes: 0 },
      { packageName: 'com.google.android.youtube', label: 'YouTube', appCategory: 'VIDEO_MEDIA', blocked: false, unlimited: true, dailyCapMinutes: 0 },
      { packageName: 'com.android.chrome', label: 'Chrome', appCategory: 'BROWSERS', blocked: false, unlimited: true, dailyCapMinutes: 0 },
      { packageName: 'org.khanacademy.android', label: 'Khan Academy', appCategory: 'EDUCATIONAL', blocked: false, unlimited: false, dailyCapMinutes: 30 },
      { packageName: 'com.android.calculator2', label: 'Calc', appCategory: 'TOOLS_CREATIVITY', blocked: false, unlimited: false, dailyCapMinutes: 15 },
      { packageName: 'com.example.misc', label: 'Misc', appCategory: 'OTHER', blocked: false, unlimited: true, dailyCapMinutes: 0 },
    ];

    const updated = applyRecommendedCategoryLimits(raw, 'parent@test.sk');
    const byPkg = new Map(
      (updated.appRules as Array<Record<string, unknown>>).map((r) => [String(r.packageName), r]),
    );
    expect(byPkg.get('com.roblox.client')).toMatchObject({ dailyCapMinutes: 45, unlimited: false, blocked: false });
    expect(byPkg.get('com.zhiliaoapp.musically')).toMatchObject({ dailyCapMinutes: 30, unlimited: false, blocked: false });
    expect(byPkg.get('com.google.android.youtube')).toMatchObject({ dailyCapMinutes: 60, unlimited: false, blocked: false });
    expect(byPkg.get('com.android.chrome')).toMatchObject({ dailyCapMinutes: 60, unlimited: false, blocked: false });
    expect(byPkg.get('org.khanacademy.android')).toMatchObject({ dailyCapMinutes: 0, unlimited: true, blocked: false });
    expect(byPkg.get('com.android.calculator2')).toMatchObject({ dailyCapMinutes: 0, unlimited: true, blocked: false });
    expect(byPkg.get('com.example.misc')).toMatchObject({ dailyCapMinutes: 60, unlimited: false, blocked: false });
  });
});
