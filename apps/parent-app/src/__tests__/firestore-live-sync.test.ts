import { describe, it, expect } from 'vitest';
import {
  createInitialAndroidFamily,
  androidStateToGuardState,
  applyAppLimits,
  applyChildDailyLimit,
  applyTimeRequestDecision,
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
});
