import { describe, it, expect } from 'vitest';
import { verifyBreakGlassSignature, verifyCanonicalJson } from '@aegisquest/shared-core';
import {
  buildServer,
  runRetentionPurge,
  FirebaseAuthAdapter,
  FcmPushAdapter,
  GcsBlobStorage,
  AEGISQUEST_SCHEMA_SQL,
  POSTGRES_TABLES,
} from '../src/index.js';

describe('@aegisquest/backend', () => {
  it('defines multi-tenant PostgreSQL schema with required tables and binding_mode', () => {
    for (const table of POSTGRES_TABLES) {
      expect(AEGISQUEST_SCHEMA_SQL).toContain(`CREATE TABLE ${table}`);
    }
    expect(AEGISQUEST_SCHEMA_SQL).toContain('DEVICE_1_TO_1');
    expect(AEGISQUEST_SCHEMA_SQL).toContain('OS_USER_SID');
    expect(AEGISQUEST_SCHEMA_SQL).toContain('OS_USER_UID');
  });

  it('enforces multi-tenant isolation, role checks, device sync & break-glass signing', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const famA = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'Alpha', email: 'a@test.local', password: 'Password123!' },
        })
      ).json();
      const famB = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'Beta', email: 'b@test.local', password: 'Password123!' },
        })
      ).json();

      const childA = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${famA.token}` },
          payload: { name: 'Leo', age: 11 },
        })
      ).json();

      // Cross-tenant read blocked
      const crossRead = await app.inject({
        method: 'GET',
        url: `/api/families/children/${childA.childId}`,
        headers: { authorization: `Bearer ${famB.token}` },
      });
      expect(crossRead.statusCode).toBe(404);

      // Enroll device with OS_USER_UID binding mode
      const enrollRes = await app.inject({
        method: 'POST',
        url: '/api/devices/enroll',
        headers: { authorization: `Bearer ${famA.token}` },
        payload: {
          childId: childA.childId,
          platform: 'LINUX',
          bindingMode: 'OS_USER_UID',
          osSubjectId: '1001',
          displayName: 'Family PC',
        },
      });
      expect(enrollRes.statusCode).toBe(201);
      const device = enrollRes.json();

      // Device sync returns verifiable ES256 signature
      const syncRes = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/sync`,
        headers: { authorization: `Bearer ${famA.token}` },
      });
      expect(syncRes.statusCode).toBe(200);
      const { snapshot, signature } = syncRes.json();
      expect(verifyCanonicalJson(snapshot, signature, famA.signingPublicKeyPem)).toBe(true);

      // Child token cannot sign break-glass
      const deniedBg = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/break-glass/sign`,
        headers: { authorization: `Bearer ${childA.childToken}` },
        payload: { nonce: 'nonce-1' },
      });
      expect(deniedBg.statusCode).toBe(403);

      // Parent signs break-glass
      const bgRes = await app.inject({
        method: 'POST',
        url: `/api/devices/${device.deviceId}/break-glass/sign`,
        headers: { authorization: `Bearer ${famA.token}` },
        payload: { nonce: 'nonce-1' },
      });
      expect(bgRes.statusCode).toBe(200);
      expect(
        verifyBreakGlassSignature(
          device.deviceId,
          'nonce-1',
          bgRes.json().signature,
          famA.signingPublicKeyPem,
        ),
      ).toBe(true);
    } finally {
      await app.close();
    }
  });

  it('purges >30d pings, proof blobs, usage logs, and tamper events while keeping RPG stats', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = (
        await app.inject({
          method: 'POST',
          url: '/api/auth/register',
          payload: { familyName: 'PurgeFam', email: 'purge@test.local', password: 'Password123!' },
        })
      ).json();
      const child = (
        await app.inject({
          method: 'POST',
          url: '/api/families/children',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { name: 'Mia', age: 9 },
        })
      ).json();
      const quest = (
        await app.inject({
          method: 'POST',
          url: '/api/quests',
          headers: { authorization: `Bearer ${reg.token}` },
          payload: { childId: child.childId, title: 'Read', type: 'READING', xpReward: 30, coinsReward: 20 },
        })
      ).json();

      const oldIso = new Date(Date.now() - 35 * 86_400_000).toISOString();
      const sub = (
        await app.inject({
          method: 'POST',
          url: `/api/quests/${quest.questId}/submit`,
          headers: { authorization: `Bearer ${child.childToken}` },
          payload: {
            proofBase64: Buffer.from('old-proof').toString('base64'),
            proofMime: 'image/jpeg',
            submittedAt: oldIso,
          },
        })
      ).json();
      await app.inject({
        method: 'POST',
        url: `/api/quests/${quest.questId}/submissions/${sub.submissionId}/review`,
        headers: { authorization: `Bearer ${reg.token}` },
        payload: { decision: 'APPROVE' },
      });

      // Seed old usage log & tamper event
      app.aegisCtx.store.usageLogs.push({
        entryId: 'u1',
        familyId: reg.familyId,
        childId: child.childId,
        deviceId: 'd1',
        category: 'GAMING',
        minutesDelta: 20,
        recordedAt: oldIso,
      });
      app.aegisCtx.store.tamperEvents.push({
        eventId: 't1',
        familyId: reg.familyId,
        deviceId: 'd1',
        eventType: 'CLOCK_SKEW',
        severity: 'WARN',
        details: {},
        recordedAt: oldIso,
      });

      const purge = await runRetentionPurge(app.aegisCtx, new Date());
      expect(purge.deletedProofBlobs).toBe(1);
      expect(purge.deletedUsageLogs).toBe(1);
      expect(purge.deletedTamperEvents).toBe(1);

      const childAfter = (
        await app.inject({
          method: 'GET',
          url: `/api/families/children/${child.childId}`,
          headers: { authorization: `Bearer ${reg.token}` },
        })
      ).json();
      expect(childAfter.coins).toBe(20);
      expect(childAfter.xp).toBe(30);
    } finally {
      await app.close();
    }
  });

  it('supports Firebase drop-in adapters', async () => {
    const auth = new FirebaseAuthAdapter({
      verifyIdToken: async () => ({ uid: 'u1', email: 'u1@example.com', familyId: 'f1' }),
    });
    expect((await auth.verifyToken('tok'))?.userId).toBe('u1');

    const sent: unknown[] = [];
    const push = new FcmPushAdapter({
      send: async (m) => {
        sent.push(m);
        return 'id-1';
      },
    });
    await push.sendPush({ targetToken: 't', title: 'Hi', body: 'World' });
    expect(sent).toHaveLength(1);

    const map = new Map<string, Buffer>();
    const gcs = new GcsBlobStorage({
      put: async (k, d) => {
        map.set(k, d);
      },
      get: async (k) => map.get(k) ?? null,
      delete: async (k) => {
        map.delete(k);
      },
    });
    await gcs.put('k', Buffer.from('v'), 'text/plain');
    expect((await gcs.get('k'))?.toString()).toBe('v');
    await gcs.delete('k');
    expect(await gcs.get('k')).toBeNull();
  });
});
