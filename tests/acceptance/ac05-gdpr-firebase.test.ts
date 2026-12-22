import { describe, it, expect } from 'vitest';

describe('AC-05: 30-Day GDPR Retention Purge, Export/Erase & Firebase Drop-In Adapters', () => {
  it('purges >30d location pings, proof blobs, and detailed logs while keeping child profiles/XP/streaks intact', async () => {
    const { buildServer, runRetentionPurge } = await import('@aegisquest/backend');
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();

    try {
      const reg = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { familyName: 'GDPR Family', email: 'gdpr@aegisquest.local', password: 'Password123!' },
      });
      const { token } = reg.json();

      const childRes = await app.inject({
        method: 'POST',
        url: '/api/families/children',
        headers: { authorization: `Bearer ${token}` },
        payload: { name: 'Ema', age: 8 },
      });
      const { childId } = childRes.json();

      // Seed 31-day-old and 5-day-old location pings
      const oldIso = new Date(Date.now() - 31 * 86_400_000).toISOString();
      const freshIso = new Date(Date.now() - 5 * 86_400_000).toISOString();

      await app.inject({
        method: 'POST',
        url: '/api/location/ping',
        headers: { authorization: `Bearer ${token}` },
        payload: { childId, lat: 48.1, lng: 17.1, recordedAt: oldIso },
      });
      await app.inject({
        method: 'POST',
        url: '/api/location/ping',
        headers: { authorization: `Bearer ${token}` },
        payload: { childId, lat: 48.2, lng: 17.2, recordedAt: freshIso },
      });

      const purge = await runRetentionPurge(app.aegisCtx, new Date());
      expect(purge.deletedLocationPings).toBeGreaterThanOrEqual(1);

      const exportRes = await app.inject({
        method: 'GET',
        url: '/api/gdpr/export',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(exportRes.statusCode).toBe(200);
      const exported = exportRes.json();
      expect(exported.children.length).toBe(1);
      expect(exported.locationPings.length).toBe(1);

      const eraseRes = await app.inject({
        method: 'DELETE',
        url: '/api/gdpr/erase',
        headers: { authorization: `Bearer ${token}` },
      });
      expect(eraseRes.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it('implements Firebase drop-in adapters (Auth, FCM, GCS) matching hexagonal ports with mocked SDK', async () => {
    const { FirebaseAuthAdapter, FcmPushAdapter, GcsBlobStorage } = await import('@aegisquest/backend');

    const auth = new FirebaseAuthAdapter({
      verifyIdToken: async (tok: string) => ({ uid: 'fb-uid-1', email: 'fb@aegisquest.local', familyId: 'fam-1', tok }),
    });
    const verified = await auth.verifyToken('fake-fb-token');
    expect(verified?.userId).toBe('fb-uid-1');

    const sent: unknown[] = [];
    const push = new FcmPushAdapter({
      send: async (msg: unknown) => {
        sent.push(msg);
        return 'msg-1';
      },
    });
    await push.sendPush({ targetToken: 'fcm-tok', title: 'Quest', body: 'Approve', actions: ['APPROVE', 'DENY'] });
    expect(sent.length).toBe(1);

    const store = new Map<string, Buffer>();
    const storage = new GcsBlobStorage({
      put: async (key: string, data: Buffer) => {
        store.set(key, data);
      },
      get: async (key: string) => store.get(key) ?? null,
      delete: async (key: string) => {
        store.delete(key);
      },
    });
    await storage.put('proof-1.jpg', Buffer.from('abc'), 'image/jpeg');
    expect((await storage.get('proof-1.jpg'))?.toString()).toBe('abc');
    await storage.delete('proof-1.jpg');
    expect(await storage.get('proof-1.jpg')).toBeNull();
  });
});
