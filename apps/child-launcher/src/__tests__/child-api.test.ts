import { describe, it, expect, vi } from 'vitest';
import { ChildApiClient } from '../lib/child-api';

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
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('ChildApiClient', () => {
  it('stores strictly childToken when connecting demo mode', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          parentToken: 'should-not-be-stored',
          childToken: 'child-only-token',
        }),
      )
      .mockResolvedValueOnce(mockJsonResponse({ name: 'Alex', level: 3, coins: 120 })) as unknown as typeof fetch;

    const storage = createMemoryStorage();
    const client = new ChildApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage,
    });

    const connected = await client.connectDemoChild();
    expect(connected.ok).toBe(true);
    expect(client.getChildToken()).toBe('child-only-token');
    expect(storage.getItem('aegisquest.child.token')).toBe('child-only-token');

    const me = await client.getMe();
    expect(me.ok).toBe(true);
    expect(me.data?.name).toBe('Alex');
  });

  it('submits photo proof, redeems reward, and sends Ask Parent request', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ submissionId: 'sub-1', status: 'PENDING' }, 201))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true, remainingCoins: 40 }))
      .mockResolvedValueOnce(mockJsonResponse({ requestId: 'ex-1', status: 'PENDING' }, 201)) as unknown as typeof fetch;

    const client = new ChildApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });
    client.setChildToken('child-jwt-abc');

    const sub = await client.submitQuest('q-1', {
      note: 'Desk clean',
      proofBase64: 'YWJj',
      proofMime: 'image/jpeg',
    });
    expect(sub.ok).toBe(true);

    const redeem = await client.redeemReward('rw-bonus-15');
    expect(redeem.ok).toBe(true);

    const req = await client.requestException('Minecraft', 15, 'Finishing build');
    expect(req.ok).toBe(true);

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://localhost:4000/api/quests/q-1/submit',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer child-jwt-abc' }),
      }),
    );
  });

  it('falls back offline without throwing when backend is unreachable', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('Failed to fetch')) as unknown as typeof fetch;
    const client = new ChildApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });
    client.setChildToken('child-tok');

    const me = await client.getMe();
    expect(me.ok).toBe(false);
    expect(me.offline).toBe(true);
  });

  it('defaults to Android bridge backend URL or 10.0.2.2:4000 inside WebView', () => {
    const g = globalThis as unknown as {
      AegisQuestAndroid?: { getBackendUrl?: () => string };
    };
    const prev = g.AegisQuestAndroid;
    try {
      g.AegisQuestAndroid = {};
      expect(new ChildApiClient({ storage: createMemoryStorage() }).baseUrl).toBe(
        'http://10.0.2.2:4000',
      );
      g.AegisQuestAndroid = { getBackendUrl: () => 'http://192.168.1.10:4000/' };
      expect(new ChildApiClient({ storage: createMemoryStorage() }).baseUrl).toBe(
        'http://192.168.1.10:4000',
      );
    } finally {
      if (prev === undefined) delete g.AegisQuestAndroid;
      else g.AegisQuestAndroid = prev;
    }
  });
});
