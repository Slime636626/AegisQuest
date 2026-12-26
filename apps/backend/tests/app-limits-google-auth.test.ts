import { describe, it, expect } from 'vitest';
import { verifyCanonicalJson } from '@aegisquest/shared-core';
import { buildServer } from '../src/index.js';

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('Google Sign-In, Installed Apps & Per-App Limits', () => {
  it('handles POST /api/auth/google for new user (201), returning user (200), missing (400), and invalid (401)', async () => {
    const app = await buildServer({
      useInMemoryDb: true,
      verifyGoogleIdToken: async (idToken) => {
        if (idToken === 'good-token') {
          return { email: 'parent@example.com', emailVerified: true, name: 'Jana Novakova' };
        }
        return null;
      },
    });
    await app.ready();

    try {
      // Missing token -> 400
      const missing = await app.inject({
        method: 'POST',
        url: '/api/auth/google',
        payload: {},
      });
      expect(missing.statusCode).toBe(400);
      expect(missing.json().error).toBe('INVALID_GOOGLE_TOKEN');

      // Invalid token -> 401
      const invalid = await app.inject({
        method: 'POST',
        url: '/api/auth/google',
        payload: { idToken: 'bad-token' },
      });
      expect(invalid.statusCode).toBe(401);
      expect(invalid.json().error).toBe('INVALID_GOOGLE_TOKEN');

      // New user -> 201
      const first = await app.inject({
        method: 'POST',
        url: '/api/auth/google',
        payload: { idToken: 'good-token', familyName: 'Novakovci' },
      });
      expect(first.statusCode).toBe(201);
      const firstBody = first.json();
      expect(firstBody.isNewUser).toBe(true);
      expect(firstBody.role).toBe('PARENT');
      expect(firstBody.email).toBe('parent@example.com');
      expect(firstBody.token).toBeTruthy();
      expect(firstBody.signingPublicKeyPem).toContain('BEGIN PUBLIC KEY');

      // Returning user -> 200 with same familyId & userId
      const second = await app.inject({
        method: 'POST',
        url: '/api/auth/google',
        payload: { idToken: 'good-token' },
      });
      expect(second.statusCode).toBe(200);
      const secondBody = second.json();
      expect(secondBody.isNewUser).toBe(false);
      expect(secondBody.familyId).toBe(firstBody.familyId);
      expect(secondBody.userId).toBe(firstBody.userId);
    } finally {
      await app.close();
    }
  });

  it('rejects unverified or expired JWT in default Google verifier when no FIREBASE_API_KEY is set', async () => {
    const savedKey = process.env.FIREBASE_API_KEY;
    const savedViteKey = process.env.VITE_FIREBASE_API_KEY;
    delete process.env.FIREBASE_API_KEY;
    delete process.env.VITE_FIREBASE_API_KEY;

    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const unverified = makeUnsignedJwt({
        email: 'unverified@example.com',
        email_verified: false,
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      expect(
        (await app.inject({ method: 'POST', url: '/api/auth/google', payload: { idToken: unverified } }))
          .statusCode,
      ).toBe(401);

      const expired = makeUnsignedJwt({
        email: 'expired@example.com',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) - 60,
      });
      expect(
        (await app.inject({ method: 'POST', url: '/api/auth/google', payload: { idToken: expired } }))
          .statusCode,
      ).toBe(401);

      const validJwt = makeUnsignedJwt({
        email: 'verified@example.com',
        email_verified: true,
        name: 'Peter',
        exp: Math.floor(Date.now() / 1000) + 3600,
      });
      const ok = await app.inject({
        method: 'POST',
        url: '/api/auth/google',
        payload: { idToken: validJwt },
      });
      expect(ok.statusCode).toBe(201);
      expect(ok.json().email).toBe('verified@example.com');
    } finally {
      if (savedKey !== undefined) process.env.FIREBASE_API_KEY = savedKey;
      if (savedViteKey !== undefined) process.env.VITE_FIREBASE_API_KEY = savedViteKey;
      await app.close();
    }
  });

  it('supports installed apps upload/get, per-app rules upsert/bulk, sync ingestion, and signed blockedPackages', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'TestFam', email: 'mom@testfam.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Tomas', age: 11 },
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
            displayName: 'Tomas Phone',
          },
        })
      ).json();

      // Upload installed apps as child
      const uploadRes = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/installed-apps`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: {
          apps: [
            { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', category: 'Sociálne', usedMinutesToday: 42 },
            { packageName: 'org.khanacademy.android', label: 'Khan Academy', category: 'Vzdelávanie', usedMinutesToday: 15 },
          ],
        },
      });
      expect(uploadRes.statusCode).toBe(200);
      expect(uploadRes.json().installedApps).toHaveLength(2);

      // Single upsert via POST /api/rules/apps (parent only)
      const childDenied = await app.inject({
        method: 'POST',
        url: '/api/rules/apps',
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', blocked: true, dailyLimitMinutes: 0 },
      });
      expect(childDenied.statusCode).toBe(403);

      const upsertRes = await app.inject({
        method: 'POST',
        url: '/api/rules/apps',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          packageName: 'com.zhiliaoapp.musically',
          label: 'TikTok',
          category: 'Sociálne',
          blocked: true,
          dailyLimitMinutes: 0,
        },
      });
      expect(upsertRes.statusCode).toBe(200);
      expect(upsertRes.json().rules.lockedApps).toContain('TikTok');

      // Bulk merge/replace via POST /api/rules/apps
      const bulkRes = await app.inject({
        method: 'POST',
        url: '/api/rules/apps',
        headers: { authorization: `Bearer ${reg.token}` },
        payload: {
          appLimits: [
            { packageName: 'com.roblox.client', label: 'Roblox', category: 'Hry', blocked: false, dailyLimitMinutes: 0 },
            { packageName: 'org.khanacademy.android', label: 'Khan Academy', category: 'Vzdelávanie', blocked: false, dailyLimitMinutes: 120 },
          ],
        },
      });
      expect(bulkRes.statusCode).toBe(200);
      expect(bulkRes.json().appLimits).toHaveLength(3);

      // Read installed apps + rules
      const getApps = await app.inject({
        method: 'GET',
        url: `/api/devices/${device.deviceId}/installed-apps`,
        headers: { authorization: `Bearer ${reg.token}` },
      });
      expect(getApps.statusCode).toBe(200);
      expect(getApps.json().installedApps).toHaveLength(2);
      expect(getApps.json().appLimits).toHaveLength(3);

      // Sync with updated installedApps -> returns ES256-signed policy with blockedPackages & appLimits
      const syncRes = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/sync`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: {
          installedApps: [
            { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', category: 'Sociálne', usedMinutesToday: 45 },
            { packageName: 'com.roblox.client', label: 'Roblox', category: 'Hry', usedMinutesToday: 20 },
            { packageName: 'org.khanacademy.android', label: 'Khan Academy', category: 'Vzdelávanie', usedMinutesToday: 25 },
          ],
        },
      });
      expect(syncRes.statusCode).toBe(200);
      const { snapshot, signature } = syncRes.json();
      expect(verifyCanonicalJson(snapshot, signature, reg.signingPublicKeyPem)).toBe(true);
      expect(snapshot.rules.appLimits).toHaveLength(3);
      expect(snapshot.rules.blockedPackages).toEqual(
        expect.arrayContaining(['com.zhiliaoapp.musically', 'com.roblox.client']),
      );
      expect(snapshot.rules.blockedPackages).not.toContain('org.khanacademy.android');

      // Overview exposes devices[].installedApps and rules.appLimits
      const overview = (
        await app.inject({
          method: 'GET',
          url: '/api/families/overview',
          headers: { authorization: `Bearer ${reg.token}` },
        })
      ).json();
      expect(overview.devices[0].installedApps).toHaveLength(3);
      expect(overview.rules.appLimits).toHaveLength(3);
    } finally {
      await app.close();
    }
  });
});
