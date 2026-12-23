import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  buildServer,
  loadFirebaseRuntimeConfig,
  createFirestoreRestClient,
} from '../src/index.js';

describe('@aegisquest/backend production empty-state & CRUD', () => {
  it('starts with an empty store (zero auto-seeded families, children, quests, devices)', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();
    try {
      expect(app.aegisCtx.store.families.size).toBe(0);
      expect(app.aegisCtx.store.users.size).toBe(0);
      expect(app.aegisCtx.store.children.size).toBe(0);
      expect(app.aegisCtx.store.quests.size).toBe(0);
      expect(app.aegisCtx.store.devices.size).toBe(0);
      expect(app.aegisCtx.store.geofenceZones.size).toBe(0);
      expect(app.aegisCtx.store.rewardItems.size).toBe(0);

      const health = await app.inject({ method: 'GET', url: '/api/health' });
      expect(health.statusCode).toBe(200);
      expect(health.json().ok).toBe(true);
      expect(health.json().firebase).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it('enforces 400 PHOTO_PROOF_REQUIRED on quests with requiresPhotoProof=true', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();
    try {
      const famRes = await app.inject({
        method: 'POST',
        url: '/api/families/create',
        payload: {
          familyName: 'Proof Family',
          email: 'proof-parent@test.local',
          password: 'Password123!',
        },
      });
      expect(famRes.statusCode).toBe(201);
      const { token: parentToken } = famRes.json();

      const childRes = await app.inject({
        method: 'POST',
        url: '/api/families/children',
        headers: { authorization: `Bearer ${parentToken}` },
        payload: { name: 'Tomas', age: 12 },
      });
      const { childId, childToken } = childRes.json();

      // Quest requiring photo proof
      const photoQuestRes = await app.inject({
        method: 'POST',
        url: '/api/quests',
        headers: { authorization: `Bearer ${parentToken}` },
        payload: {
          childId,
          title: 'Clean desk',
          type: 'CHORE',
          xpReward: 40,
          coinsReward: 30,
          requiresPhotoProof: true,
        },
      });
      expect(photoQuestRes.statusCode).toBe(201);
      const photoQuest = photoQuestRes.json();
      expect(photoQuest.requiresPhotoProof).toBe(true);

      // Missing both proofBase64 and proofUrl -> 400 PHOTO_PROOF_REQUIRED
      const rejectedNoProof = await app.inject({
        method: 'POST',
        url: `/api/quests/${photoQuest.questId}/submit`,
        headers: { authorization: `Bearer ${childToken}` },
        payload: { note: 'Trust me!' },
      });
      expect(rejectedNoProof.statusCode).toBe(400);
      expect(rejectedNoProof.json()).toEqual({ error: 'PHOTO_PROOF_REQUIRED' });

      // Whitespace-only proofUrl / proofBase64 -> still 400 PHOTO_PROOF_REQUIRED
      const rejectedBlankProof = await app.inject({
        method: 'POST',
        url: `/api/quests/${photoQuest.questId}/submit`,
        headers: { authorization: `Bearer ${childToken}` },
        payload: { proofUrl: '   ', proofBase64: '  ' },
      });
      expect(rejectedBlankProof.statusCode).toBe(400);
      expect(rejectedBlankProof.json()).toEqual({ error: 'PHOTO_PROOF_REQUIRED' });

      // Providing proofUrl -> 201
      const okUrl = await app.inject({
        method: 'POST',
        url: `/api/quests/${photoQuest.questId}/submit`,
        headers: { authorization: `Bearer ${childToken}` },
        payload: { proofUrl: 'https://storage.googleapis.com/aegisquest-1a37c/proof.jpg' },
      });
      expect(okUrl.statusCode).toBe(201);
      expect(okUrl.json().proofUrl).toBe('https://storage.googleapis.com/aegisquest-1a37c/proof.jpg');

      // Providing proofBase64 -> 201
      const okBase64 = await app.inject({
        method: 'POST',
        url: `/api/quests/${photoQuest.questId}/submit`,
        headers: { authorization: `Bearer ${childToken}` },
        payload: {
          proofBase64: Buffer.from('jpeg-bytes').toString('base64'),
          proofMime: 'image/jpeg',
        },
      });
      expect(okBase64.statusCode).toBe(201);
      expect(okBase64.json().proofStorageKey).toBeTruthy();

      // Quest WITHOUT requiresPhotoProof -> 201 even without proof
      const normalQuest = (
        await app.inject({
          method: 'POST',
          url: '/api/quests',
          headers: { authorization: `Bearer ${parentToken}` },
          payload: { childId, title: 'Read 10 min', type: 'READING', xpReward: 20, coinsReward: 15 },
        })
      ).json();
      const okNoProof = await app.inject({
        method: 'POST',
        url: `/api/quests/${normalQuest.questId}/submit`,
        headers: { authorization: `Bearer ${childToken}` },
        payload: { note: 'Done reading!' },
      });
      expect(okNoProof.statusCode).toBe(201);
    } finally {
      await app.close();
    }
  });

  it('supports full CRUD for geofences, shop items, child PATCH, and device pair-code', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();
    try {
      const famA = (
        await app.inject({
          method: 'POST',
          url: '/api/families/create',
          payload: { familyName: 'FamA', email: 'fama@test.local', password: 'Password123!' },
        })
      ).json();
      const famB = (
        await app.inject({
          method: 'POST',
          url: '/api/families/create',
          payload: { familyName: 'FamB', email: 'famb@test.local', password: 'Password123!' },
        })
      ).json();

      // Create & PATCH child
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${famA.token}` },
          payload: { name: 'Lukas', age: 9 },
        })
      ).json();

      const patchChildDenied = await app.inject({
        method: 'PATCH',
        url: `/api/families/children/${child.childId}`,
        headers: { authorization: `Bearer ${child.childToken}` },
        payload: { name: 'Hacked' },
      });
      expect(patchChildDenied.statusCode).toBe(403);

      const patchedChild = await app.inject({
        method: 'PATCH',
        url: `/api/families/children/${child.childId}`,
        headers: { authorization: `Bearer ${famA.token}` },
        payload: { name: 'Lukáš', age: 10 },
      });
      expect(patchedChild.statusCode).toBe(200);
      expect(patchedChild.json().name).toBe('Lukáš');
      expect(patchedChild.json().age).toBe(10);

      // Geofence CRUD
      const badGeo = await app.inject({
        method: 'POST',
        url: '/api/geofences',
        headers: { authorization: `Bearer ${famA.token}` },
        payload: { name: 'Bad', lat: 999, lng: 17, radiusMeters: 100 },
      });
      expect(badGeo.statusCode).toBe(400);

      const geoRes = await app.inject({
        method: 'POST',
        url: '/api/geofences',
        headers: { authorization: `Bearer ${famA.token}` },
        payload: { name: 'School', lat: 48.1486, lng: 17.1077, radiusMeters: 200 },
      });
      expect(geoRes.statusCode).toBe(201);
      const zone = geoRes.json();

      const listGeoA = await app.inject({
        method: 'GET',
        url: '/api/geofences',
        headers: { authorization: `Bearer ${famA.token}` },
      });
      expect(listGeoA.statusCode).toBe(200);
      expect(listGeoA.json().zones).toHaveLength(1);

      // Cross-tenant delete blocked
      const delGeoB = await app.inject({
        method: 'DELETE',
        url: `/api/geofences/${zone.zoneId}`,
        headers: { authorization: `Bearer ${famB.token}` },
      });
      expect(delGeoB.statusCode).toBe(404);

      const delGeoA = await app.inject({
        method: 'DELETE',
        url: `/api/geofences/${zone.zoneId}`,
        headers: { authorization: `Bearer ${famA.token}` },
      });
      expect(delGeoA.statusCode).toBe(200);
      expect(
        (
          await app.inject({
            method: 'GET',
            url: '/api/geofences',
            headers: { authorization: `Bearer ${famA.token}` },
          })
        ).json().zones,
      ).toHaveLength(0);

      // Shop items CRUD
      const itemRes = await app.inject({
        method: 'POST',
        url: '/api/shop/items',
        headers: { authorization: `Bearer ${famA.token}` },
        payload: {
          title: 'Movie night',
          kind: 'REAL_WORLD',
          costCoins: 100,
          dailyCapPerChild: 1,
        },
      });
      expect(itemRes.statusCode).toBe(201);
      const item = itemRes.json();

      const listItemsChild = await app.inject({
        method: 'GET',
        url: '/api/shop/items',
        headers: { authorization: `Bearer ${child.childToken}` },
      });
      expect(listItemsChild.statusCode).toBe(200);
      expect(listItemsChild.json().items).toHaveLength(1);

      const delItemB = await app.inject({
        method: 'DELETE',
        url: `/api/shop/items/${item.id}`,
        headers: { authorization: `Bearer ${famB.token}` },
      });
      expect(delItemB.statusCode).toBe(404);

      const delItemA = await app.inject({
        method: 'DELETE',
        url: `/api/shop/items/${item.id}`,
        headers: { authorization: `Bearer ${famA.token}` },
      });
      expect(delItemA.statusCode).toBe(200);

      // Device pair-code generation
      const device = (
        await app.inject({
          method: 'POST',
          url: '/api/devices/enroll',
          headers: { authorization: `Bearer ${famA.token}` },
          payload: {
            childId: child.childId,
            platform: 'ANDROID',
            bindingMode: 'DEVICE_1_TO_1',
            displayName: 'Lukas Phone',
          },
        })
      ).json();

      const pairDenied = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/pair-code`,
        headers: { authorization: `Bearer ${child.childToken}` },
      });
      expect(pairDenied.statusCode).toBe(403);

      const pairRes = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/pair-code`,
        headers: { authorization: `Bearer ${famA.token}` },
      });
      expect(pairRes.statusCode).toBe(201);
      const pairBody = pairRes.json();
      expect(pairBody.code).toMatch(/^AEG-[A-F0-9]{8}$/);
      expect(pairBody.deviceId).toBe(device.deviceId);
      expect(JSON.parse(pairBody.qrPayload).code).toBe(pairBody.code);
    } finally {
      await app.close();
    }
  });

  it('falls back gracefully to local mode when Firebase service account is absent', async () => {
    const missingCfg = loadFirebaseRuntimeConfig({
      FIREBASE_PROJECT_ID: 'aegisquest-1a37c',
      FIREBASE_SERVICE_ACCOUNT_PATH: '/nonexistent/service-account.json',
      STORAGE_PROVIDER: 'local',
    });
    expect(missingCfg.configured).toBe(false);
    expect(missingCfg.mode).toBe('local');
    expect(missingCfg.storageProvider).toBe('local');
    expect(missingCfg.projectId).toBe('aegisquest-1a37c');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aegis-fb-cfg-'));
    try {
      const dummyPath = path.join(tmpDir, 'dummy.json');
      fs.writeFileSync(dummyPath, '{}', 'utf8');
      const presentCfg = loadFirebaseRuntimeConfig({
        FIREBASE_PROJECT_ID: 'aegisquest-1a37c',
        FIREBASE_SERVICE_ACCOUNT_PATH: dummyPath,
      });
      expect(presentCfg.configured).toBe(true);
      expect(presentCfg.mode).toBe('firebase');
      expect(presentCfg.storageProvider).toBe('local');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    const calls: string[] = [];
    const rest = createFirestoreRestClient({
      projectId: 'aegisquest-1a37c',
      getAccessToken: async () => 'tok',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${String(url)}`);
        return new Response(JSON.stringify({ name: 'ok' }), { status: 200 });
      }) as typeof fetch,
    });
    expect(await rest.setDocument('families/f1', { familyName: 'Test', active: true })).toBe(true);
    expect(await rest.getDocument('families/f1')).toEqual({ name: 'ok' });
    expect(await rest.deleteDocument('families/f1')).toBe(true);
    expect(calls).toHaveLength(3);
  });
});
