import { describe, it, expect, vi } from 'vitest';
import { ParentApiClient } from '../lib/api-client';
import { signInWithGooglePopup } from '../lib/firebase-config';
import {
  mergeInstalledAppsWithLimits,
  upsertAppLimitRule,
} from '../lib/guard-logic';
import { createEmptyGuardState } from '../data/empty-state';
import { gl } from '../lib/i18n';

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

describe('Google Sign-In & Installed Child Apps / Per-App Limits', () => {
  it('starts with empty installedApps and appLimits in production state', () => {
    const empty = createEmptyGuardState();
    expect(empty.installedApps).toEqual([]);
    expect(empty.appLimits).toEqual([]);
    expect(gl('sk', 'continueWithGoogle')).toBe('Pokračovať cez Google');
    expect(gl('en', 'continueWithGoogle')).toBe('Continue with Google');
    expect(gl('sk', 'installedAppsTitle')).toContain('Nainštalované aplikácie');
    expect(gl('en', 'installedAppsTitle')).toContain('Installed Child Apps');
  });

  it('returns FIREBASE_NOT_CONFIGURED when Google Sign-In config is empty', async () => {
    const res = await signInWithGooglePopup({
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe('FIREBASE_NOT_CONFIGURED');
  });

  it('authenticates via POST /api/auth/google and persists parent session', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      mockJsonResponse({
        token: 'google-parent-jwt',
        userId: 'u-google-1',
        familyId: 'fam-google-1',
        email: 'parent@gmail.com',
        isNewUser: true,
      }, 201),
    ) as unknown as typeof fetch;

    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });

    const res = await client.loginWithGoogle('fb-id-token-xyz', 'Test Family');
    expect(res.ok).toBe(true);
    expect(res.data?.isNewUser).toBe(true);
    expect(client.getToken()).toBe('google-parent-jwt');
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:4000/api/auth/google',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ idToken: 'fb-id-token-xyz', familyName: 'Test Family' }),
      }),
    );
  });

  it('fetches device installed apps and saves updated per-app limits', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          deviceId: 'dev-1',
          installedApps: [
            {
              packageName: 'com.google.android.youtube',
              label: 'YouTube',
              category: 'Video',
              usedMinutesToday: 25,
            },
          ],
          appLimits: [],
        }),
      )
      .mockResolvedValueOnce(
        mockJsonResponse({
          ok: true,
          appLimits: [
            {
              packageName: 'com.google.android.youtube',
              label: 'YouTube',
              category: 'Video',
              blocked: true,
              dailyLimitMinutes: 0,
            },
          ],
        }),
      ) as unknown as typeof fetch;

    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });
    client.setSession({ token: 'parent-tok' });

    const appsRes = await client.getDeviceInstalledApps('dev-1');
    expect(appsRes.ok).toBe(true);
    expect(appsRes.data?.installedApps?.[0].packageName).toBe('com.google.android.youtube');

    const saveRes = await client.updateAppLimits([
      {
        packageName: 'com.google.android.youtube',
        label: 'YouTube',
        category: 'Video',
        blocked: true,
        dailyLimitMinutes: 0,
      },
    ]);
    expect(saveRes.ok).toBe(true);
    expect(fetchImpl).toHaveBeenLastCalledWith(
      'http://localhost:4000/api/rules/apps',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer parent-tok' }),
      }),
    );
  });

  it('merges detected apps with existing rules and auto-blocks at 0 min', () => {
    const merged = mergeInstalledAppsWithLimits(
      [
        { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', category: 'Video', usedMinutesToday: 10 },
        { packageName: 'org.khanacademy.android', label: 'Khan Academy', category: 'Education', usedMinutesToday: 5 },
      ],
      [
        { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', category: 'Video', blocked: true, dailyLimitMinutes: 0 },
      ],
    );

    expect(merged).toHaveLength(2);
    expect(merged.find((r) => r.packageName === 'com.zhiliaoapp.musically')?.blocked).toBe(true);
    expect(merged.find((r) => r.packageName === 'org.khanacademy.android')?.dailyLimitMinutes).toBe(60);

    const updated = upsertAppLimitRule(merged, {
      packageName: 'org.khanacademy.android',
      label: 'Khan Academy',
      dailyLimitMinutes: 0,
    });
    expect(updated.find((r) => r.packageName === 'org.khanacademy.android')?.blocked).toBe(true);
    expect(updated.find((r) => r.packageName === 'org.khanacademy.android')?.dailyLimitMinutes).toBe(0);
  });
});
